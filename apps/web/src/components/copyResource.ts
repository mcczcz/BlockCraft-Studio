import { SHORT_NAME_REGEX, VirtualFileSystem, type VfsSnapshot } from "@mc-studio/bedrock";
import { blockInfo, editable, obj, readJson, rows, str, type Row } from "./blockLoot.js";
import { entityFiles, entityInfo } from "./entity.js";
import { languageResource, parseLang } from "./languages.js";

export function suggestCopyId(source: string, prefix: string, occupied: Set<string>) {
  const clean = source.toLowerCase().replace(/[^a-z0-9_]/g, "_");
  const stem = /^[a-z]/.test(clean) ? clean : prefix + "_" + clean;
  for (let n = 1; ; n++) {
    const suffix = n === 1 ? "_copy" : "_copy" + n;
    const candidate = stem.slice(0, 64 - suffix.length) + suffix;
    if (!occupied.has(candidate)) return candidate;
  }
}

export function suggestDefinitionId(snapshot: VfsSnapshot, kind: "blocks" | "entities", path: string) {
  const occupied = new Set<string>();
  const block = kind === "blocks";
  const pattern = block ? /^BP\/blocks\/(.+)\.json$/i : /^BP\/(?:entities|spawn_rules)\/(.+)\.json$/i;
  for (const file of Object.keys(snapshot.files)) {
    const match = pattern.exec(file);
    if (match) {
      occupied.add(match[1]!.toLowerCase());
      const doc = readJson(snapshot, file);
      const id = block ? blockInfo(doc ?? {}).identifier
        : entityInfo(doc, /^BP\/entities\//i.test(file) ? "entities" : "spawn_rules").identifier;
      if (id) occupied.add(id.split(":").pop()!.toLowerCase());
    } else if (block) {
      const loot = /^BP\/loot_tables\/blocks\/(.+)\.json$/i.exec(file);
      if (loot) occupied.add(loot[1]!.toLowerCase());
    }
  }
  const stem = path.split("/").pop()!.replace(/\.json$/i, "");
  return suggestCopyId(stem, block ? "block" : "entity", occupied);
}


// Work from the original language documents, not the defaults written by the item builder.
export function copyNames(
  snapshot: VfsSnapshot,
  vfs: VirtualFileSystem,
  path: string,
  targetKey: string,
  translations: boolean,
  names?: { zh: string; en: string },
) {
  const source = languageResource(snapshot, path);
  // A literal display name (e.g. text containing spaces) need not have a language key.
  let hasTranslation = false;
  const paths = new Map<string, string>();
  // The item builder has already resolved or created the two default language files.
  for (const file of vfs.listFiles()) {
    if (!/^RP\/texts\/[^/]+\.lang$/i.test(file)) continue;
    const lower = file.toLowerCase();
    const previous = paths.get(lower);
    if (previous) throw new Error(`语言文件 ${previous} 和 ${file} 仅大小写不同，请先合并。`);
    paths.set(lower, file);
  }
  for (const [lower, file] of paths) {
    const entry = snapshot.files[file];
    if (entry?.kind === "binary") throw new Error(`${file} 不是文本，无法检查语言键。`);
    const doc = parseLang(entry?.content ?? "");
    if (doc.entries.has(targetKey)) throw new Error(`${file} 已有 ${targetKey}，请更换 ID。`);
    const original = source && doc.entries.get(source.key);
    if (original) hasTranslation = true;
    const override = lower === "rp/texts/zh_cn.lang" ? names?.zh
      : lower === "rp/texts/en_us.lang" ? names?.en : undefined;
    if (override === undefined && !translations) continue;
    if (override === undefined && source && doc.duplicates.has(source.key))
      throw new Error(`${file} 有重复语言键 ${source.key}，请先处理。`);
    const value = override ?? original?.value;
    if (value !== undefined) vfs.writeText(file, doc.patch(new Map([[targetKey, value]])));
  }
  return hasTranslation || source?.key.startsWith("tile.");
}

function redirectDrops(entries: Row[], source: string, target: string) {
  for (const entry of entries) {
    if (entry.type === "item" && entry.name === source) entry.name = target;
    if (rows(entry.children)) redirectDrops(entry.children, source, target);
  }
}

export function copyDefinition(
  snapshot: VfsSnapshot,
  kind: "blocks" | "entities",
  path: string,
  namespace: string,
  name: string,
  related: boolean,
  translations: boolean,
) {
  if (!SHORT_NAME_REGEX.test(name)) throw new Error("请输入以小写字母开头的英文 ID，仅可包含小写字母、数字和下划线。");
  const id = namespace + ":" + name;
  const file = `BP/${kind}/${name}.json`;
  const vfs = VirtualFileSystem.fromSnapshot(snapshot);
  const doc = readJson(snapshot, path);
  if (!doc) throw new Error("请先修复原文件的 JSON。");
  const paths = Object.keys(snapshot.files);
  const existing = new Set(paths.map((p) => p.toLowerCase()));
  function write(target: string, data: Row) {
    if (existing.has(target.toLowerCase())) throw new Error(`${target} 已存在，请更换 ID。`);
    vfs.writeJson(target, data);
  }
  if (kind === "blocks") {
    const { description, components, identifier } = blockInfo(doc);
    if (!editable(doc, kind)) throw new Error("请先修复方块定义。");
    if (paths.some((p) => /^BP\/blocks\/.+\.json$/i.test(p) && blockInfo(readJson(snapshot, p) ?? {}).identifier === id))
      throw new Error(`方块 ${id} 已存在。`);
    description.identifier = id;
    const key = `tile.${id}.name`;
    const display = components["minecraft:display_name"];
    const localized = copyNames(snapshot, vfs, path, key, translations);
    if (localized && display !== undefined) {
      components["minecraft:display_name"] = typeof display === "string" ? key : { ...obj(display), value: key };
    }
    const loot = str(components["minecraft:loot"]);
    if (related && loot) {
      const table = readJson(snapshot, "BP/" + loot);
      if (!/^loot_tables\/.+\.json$/i.test(loot) || !table || !rows(table.pools))
        throw new Error(`无法复制 ${loot}，请修复战利品表或取消关联复制。`);
      for (const pool of table.pools) {
        if (!rows(pool.entries)) throw new Error(`请检查 ${loot} 的掉落项。`);
        redirectDrops(pool.entries, identifier, id);
      }
      const destination = `loot_tables/blocks/${name}.json`;
      write("BP/" + destination, table);
      components["minecraft:loot"] = destination;
    }
  } else {
    const source = entityInfo(doc, kind);
    if (!source.valid) throw new Error("请先修复实体定义。");
    if (entityFiles(snapshot, kind).some((entry) => entry.identifier === id))
      throw new Error(`实体 ${id} 已存在。`);
    source.description.identifier = id;
    copyNames(snapshot, vfs, path, `entity.${id}.name`, translations);
    const rules = entityFiles(snapshot, "spawn_rules");
    if (rules.some((entry) => entry.identifier === id)) throw new Error(`已有 ${id} 的生成规则，请更换 ID。`);
    const matches = rules.filter((entry) => entry.identifier === source.identifier);
    if (related && matches.length) {
      if (matches.length > 1) throw new Error("原实体有多份生成规则，请先处理或取消关联复制。");
      const rule = readJson(snapshot, matches[0]!.path);
      const info = entityInfo(rule, "spawn_rules");
      if (!rule || !info.valid) throw new Error("请先修复关联的生成规则。");
      info.description.identifier = id;
      write(`BP/spawn_rules/${name}.json`, rule);
    }
  }
  write(file, doc);
  return { before: snapshot, after: vfs.toSnapshot(), target: file };
}
