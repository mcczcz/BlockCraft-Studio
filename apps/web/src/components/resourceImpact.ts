import { textureUsers, type ProjectReferences, type VfsSnapshot } from "@mc-studio/bedrock";
import type { WorkspaceModule } from "../workspace.js";
import { blockInfo, linkedBlocks, obj, readJson, str } from "./blockLoot.js";
import { entityFiles, entityInfo } from "./entity.js";
import { featureFiles, featureInfo } from "./feature.js";
import { linkedTraders } from "./trade.js";
import { packLabels, type PackKind } from "./packFields.js";

export type LibraryId = Exclude<
  WorkspaceModule["id"],
  "languages" | "scripts" | "resources" | "references" | "files"
>;
export const labels: Record<LibraryId, string> = {
  items: "物品",
  blocks: "方块",
  entities: "实体",
  spawn_rules: "实体生成规则",
  features: "地物",
  feature_rules: "地物生成规则",
  loot_tables: "战利品表",
  trading: "交易表",
  recipes: "配方",
  textures: "贴图",
  ...packLabels,
};

// Include links maintained by the individual editors as well as the project index.
export function resourceImpact(
  kind: LibraryId,
  path: string,
  snapshot: VfsSnapshot,
  index: ProjectReferences,
) {
  const affected = new Map<string, Set<string>>();
  function add(file: string | undefined, role: string) {
    if (!file || file === path) return;
    const roles = affected.get(file) ?? new Set();
    roles.add(role);
    affected.set(file, roles);
  }
  for (const node of index.byPath.get(path) ?? []) {
    for (const link of node.incoming) add(index.nodes.get(link.from)?.path, link.role);
    if (node.kind === "recipe") {
      for (const link of node.outgoing) {
        if (link.role === "配方产物") add(index.nodes.get(link.to)?.path, "将失去此配方的产出途径");
      }
    }
    if (node.kind === "texture") {
      for (const key of textureUsers(index, node)) add(index.nodes.get(key)?.path, "物品图标");
    }
  }
  const doc = readJson(snapshot, path);
  if (kind === "loot_tables") {
    for (const file of linkedBlocks(snapshot, path)) add(file, "方块掉落");
  }
  if (kind === "trading") {
    for (const file of linkedTraders(snapshot, path)) add(file, "实体交易");
  }
  if (kind === "entities" || kind === "spawn_rules") {
    const { identifier } = entityInfo(doc, kind);
    const other = kind === "entities" ? "spawn_rules" : "entities";
    if (identifier) {
      for (const entry of entityFiles(snapshot, other)) {
        if (entry.identifier === identifier) add(entry.path, labels[other]);
      }
    }
  }
  if (kind === "features" || kind === "feature_rules") {
    const { identifier, targets } = featureInfo(doc, kind);
    for (const entry of featureFiles(snapshot)) {
      if (kind === "features" && identifier && entry.targets.includes(identifier))
        add(entry.path, labels[entry.kind]);
      if (
        kind === "feature_rules" &&
        entry.kind === "features" &&
        targets.includes(entry.identifier)
      )
        add(entry.path, "关联地物");
    }
  }
  if (kind === "textures") {
    const atlas = "RP/textures/terrain_texture.json";
    const data = obj(readJson(snapshot, atlas)?.texture_data);
    const keys = new Set<string>();
    for (const [key, value] of Object.entries(data)) {
      const sources = obj(value).textures;
      for (const entry of Array.isArray(sources) ? sources : [sources]) {
        const source = str(entry) || str(obj(entry).path);
        if (source && "RP/" + source.replace(/\.png$/i, "") + ".png" === path) {
          keys.add(key);
          add(atlas, "方块贴图映射 · " + key);
        }
      }
    }
    if (keys.size) {
      for (const file of Object.keys(snapshot.files)) {
        if (!/^BP\/blocks\/.+\.json$/i.test(file)) continue;
        const { components } = blockInfo(readJson(snapshot, file) ?? {});
        for (const face of Object.values(obj(components["minecraft:material_instances"]))) {
          if (keys.has(str(obj(face).texture))) add(file, "方块材质");
        }
      }
    }
  }
  return affected;
}
