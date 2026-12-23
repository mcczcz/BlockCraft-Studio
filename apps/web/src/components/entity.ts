import { TARGET_FORMAT_VERSION, type VfsSnapshot } from "@mc-studio/bedrock";
import { type Row, isRow, obj, readJson, rows, str } from "./blockLoot.js";

export const entityPaths = {
  entities: (path: string) => /^BP\/entities\/.+\.json$/i.test(path),
  spawn_rules: (path: string) => /^BP\/spawn_rules\/.+\.json$/i.test(path),
};
export type EntityKind = keyof typeof entityPaths;

export function entityInfo(doc: Row | undefined, kind: EntityKind) {
  const entity = kind === "entities";
  const root = entity ? "minecraft:entity" : "minecraft:spawn_rules";
  const body = obj(doc?.[root]);
  const description = obj(body.description);
  const identifier = str(description.identifier);
  const components = obj(body.components);
  const conditions = rows(body.conditions) ? body.conditions : [];
  const valid = !!identifier && (entity
    ? body.components === undefined || isRow(body.components)
    : body.conditions === undefined || rows(body.conditions));
  const detail = entity
    ? `${Object.keys(components).length} 个组件 · ${Object.keys(obj(body.component_groups)).length} 个组件组`
    : `${conditions.length} 组生成条件 · ${str(description.population_control) || "未指定种群"}`;
  return { root, body, description, identifier, components, conditions, valid, detail };
}

export function entityFiles(snapshot: VfsSnapshot, kind: EntityKind) {
  return Object.keys(snapshot.files).filter(entityPaths[kind]).map((path) => ({
    path,
    identifier: entityInfo(readJson(snapshot, path), kind).identifier,
  }));
}

export function newCondition(): Row {
  return {
    "minecraft:spawns_on_surface": {},
    "minecraft:weight": { default: 10 },
    "minecraft:herd": { min_size: 1, max_size: 3 },
    "minecraft:brightness_filter": { min: 7, max: 15, adjust_for_weather: false },
    "minecraft:biome_filter": { test: "has_biome_tag", operator: "==", value: "overworld" },
  };
}

export function newEntityFile(kind: EntityKind, identifier: string) {
  if (kind === "spawn_rules") {
    return {
      format_version: "1.8.0",
      "minecraft:spawn_rules": {
        description: { identifier, population_control: "animal" },
        conditions: [newCondition()],
      },
    };
  }
  return {
    format_version: TARGET_FORMAT_VERSION,
    "minecraft:entity": {
      description: { identifier, is_spawnable: true, is_summonable: true, is_experimental: false },
      components: {
        "minecraft:health": { value: 20, max: 20 },
        "minecraft:collision_box": { width: 0.6, height: 1.8 },
        "minecraft:movement": { value: 0.25 },
        "minecraft:physics": {},
      },
    },
  };
}
