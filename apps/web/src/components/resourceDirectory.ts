import type { ProjectReferences, VfsSnapshot } from "@mc-studio/bedrock";
import { obj, readJson, str } from "./blockLoot.js";
import { baseName } from "./fileOperations.js";
import { resourceIdentity, validKey } from "./languages.js";

type ResourceFile = {
  path: string;
  title: string;
  aliases: string[];
  uses: Map<string, string>;
  users: Map<string, string>;
};

// File-level navigation only. Keep the validation index and its individual JSON pointers intact.
export function resourceDirectory(snapshot: VfsSnapshot, references: ProjectReferences) {
  const files = new Map<string, ResourceFile>();
  const translations = new Map<string, { path: string; label: string }[]>();
  const clients = new Map<string, string>();
  const models = new Map<string, string>();
  const animations = new Map<string, string>();
  const descriptions = new Map<string, Record<string, unknown>>();
  const terrain = "RP/textures/terrain_texture.json";
  const atlas = obj(readJson(snapshot, terrain)?.texture_data);

  function link(from: string, to: string | undefined, role: string) {
    if (!to || from === to) return;
    const source = files.get(from);
    const target = files.get(to);
    if (!source || !target) return;
    if (!source.uses.has(to) || source.uses.get(to) === "其他字段") {
      source.uses.set(to, role);
      target.users.set(from, role);
    }
  }

  for (const path of Object.keys(snapshot.files).sort()) {
    const aliases: string[] = [];
    files.set(path, { path, title: baseName(path), aliases, uses: new Map(), users: new Map() });
    for (const n of references.byPath.get(path) ?? []) {
      aliases.push(n.id);
      if (n.label) aliases.push(n.label);
      if (n.kind === "language") {
        const entries = translations.get(n.id) ?? [];
        entries.push({ path, label: n.label ?? "" });
        translations.set(n.id, entries);
      }
    }
    if (/^RP\/entity\/.+\.json$/i.test(path)) {
      const desc = obj(obj(readJson(snapshot, path)?.["minecraft:client_entity"]).description);
      const id = str(desc.identifier);
      if (id) {
        clients.set(id, path);
        descriptions.set(path, desc);
        aliases.push(id);
      }
    } else if (/^RP\/models\/.+\.json$/i.test(path)) {
      const list = readJson(snapshot, path)?.["minecraft:geometry"];
      if (Array.isArray(list))
        for (const geo of list) {
          const id = str(obj(obj(geo).description).identifier);
          if (id) {
            models.set(id, path);
            aliases.push(id);
          }
        }
    } else if (/^(BP|RP)\/(animations|animation_controllers)\/.+\.json$/i.test(path)) {
      const doc = readJson(snapshot, path);
      for (const id of [
        ...Object.keys(obj(doc?.animations)),
        ...Object.keys(obj(doc?.animation_controllers)),
      ]) {
        animations.set(path.slice(0, 3) + id, path);
        aliases.push(id);
      }
    }
  }

  function texture(from: string, value: unknown) {
    const rel = str(value) || str(obj(value).path);
    if (rel) link(from, "RP/" + rel.replace(/\.png$/i, "") + ".png", "贴图");
  }
  function appearance(from: string, desc: Record<string, unknown>) {
    for (const ref of Object.values(obj(desc.geometry))) link(from, models.get(str(ref)), "模型");
    for (const ref of Object.values(obj(desc.textures))) texture(from, ref);
    for (const ref of Object.values(obj(desc.animations)))
      link(from, animations.get("RP/" + str(ref)), "动画");
  }
  for (const [path, desc] of descriptions) appearance(path, desc);

  for (const file of files.values()) {
    const { path, aliases } = file;
    for (const node of references.byPath.get(path) ?? []) {
      for (const edge of node.outgoing) {
        const target = references.nodes.get(edge.to);
        link(path, target?.path, edge.role);
        // Resolve the specific icon, not every image in the shared item atlas.
        if (target?.kind === "icon") {
          for (const image of target.outgoing)
            link(path, references.nodes.get(image.to)?.path, "贴图");
        }
      }
    }
    const source = resourceIdentity(snapshot, path);
    if (!source) continue;
    const names = validKey(source.key) ? (translations.get(source.key) ?? []) : [];
    for (const name of names) {
      link(path, name.path, "名称翻译");
      aliases.push(name.label);
    }
    const label =
      names.find((n) => n.path.endsWith("/zh_CN.lang"))?.label ||
      names[0]?.label ||
      references.byPath.get(path)?.[0]?.label ||
      source.explicit;
    if (label) file.title = label;
    aliases.push(source.id, source.key);
    if (source.kind === "entities") {
      const client = clients.get(source.id);
      if (client) {
        link(path, client, "客户端实体");
        appearance(path, descriptions.get(client)!);
      }
      const body = obj(readJson(snapshot, path)?.["minecraft:entity"]);
      for (const ref of Object.values(obj(obj(body.description).animations))) {
        link(path, animations.get("BP/" + str(ref)), "行为动画");
      }
      const table = str(obj(obj(body.components)["minecraft:loot"]).table);
      if (table) link(path, "BP/" + table, "掉落物");
    } else if (source.kind === "blocks") {
      const body = obj(readJson(snapshot, path)?.["minecraft:block"]);
      const variants = Array.isArray(body.permutations) ? body.permutations : [];
      for (const variant of [body, ...variants]) {
        const components = obj(obj(variant).components);
        const geo = components["minecraft:geometry"];
        link(path, models.get(str(geo) || str(obj(geo).identifier)), "模型");
        const loot = str(components["minecraft:loot"]);
        if (loot) link(path, "BP/" + loot, "掉落物");
        for (const material of Object.values(obj(components["minecraft:material_instances"]))) {
          const key = str(obj(material).texture);
          const value = obj(atlas[key]).textures;
          if (!value) continue;
          link(path, terrain, "方块贴图映射");
          for (const image of Array.isArray(value) ? value : [value]) texture(path, image);
        }
      }
    }
  }
  return files;
}

export type ResourceDirectory = ReturnType<typeof resourceDirectory>;
