import { TARGET_FORMAT_VERSION, type VfsSnapshot } from "@mc-studio/bedrock";

export type Row = Record<string, unknown>;
export type DefinitionKind = "blocks" | "loot_tables";
export const isRow = (value: unknown): value is Row =>
  !!value && typeof value === "object" && !Array.isArray(value);
export const obj = (value: unknown): Row => (isRow(value) ? value : {});
export const str = (value: unknown) => (typeof value === "string" ? value : "");
export const rows = (value: unknown): value is Row[] => Array.isArray(value) && value.every(isRow);

export function readJson(snapshot: VfsSnapshot, path: string) {
  const file = snapshot.files[path];
  if (file?.kind !== "text") return;
  try {
    const parsed: unknown = JSON.parse(file.content);
    if (isRow(parsed)) return parsed;
  } catch {
    return;
  }
}

export function blockInfo(doc: Row) {
  const body = obj(doc["minecraft:block"]);
  const description = obj(body.description);
  const identifier = str(description.identifier);
  const components = obj(body.components);
  const key = str(components["minecraft:display_name"]) || "tile." + identifier + ".name";
  return { body, description, identifier, components, key };
}
export function withComponents(doc: Row, patch: Row) {
  const { body, components } = blockInfo(doc);
  return { ...doc, "minecraft:block": { ...body, components: { ...components, ...patch } } };
}

export function editable(doc: Row | undefined, kind: DefinitionKind) {
  if (!doc) return false;
  if (kind === "loot_tables")
    return rows(doc.pools) && doc.pools.every((pool) => rows(pool.entries));
  const { identifier, body } = blockInfo(doc);
  return !!identifier && (body.components === undefined || isRow(body.components));
}

export function translation(snapshot: VfsSnapshot, locale: string, key: string) {
  const path = "RP/texts/" + locale + ".lang";
  const file = snapshot.files[path];
  const text = file?.kind === "text" ? file.content : "";
  const lines = text.split("\n");
  const prefix = key + "=";
  const index = lines.findIndex((line) => line.startsWith(prefix));
  return {
    path,
    value: lines[index]?.slice(prefix.length).replace(/\r$/, "") ?? "",
    set(value: string) {
      const line = prefix + value;
      if (index < 0) return text + (text && !text.endsWith("\n") ? "\n" : "") + line + "\n";
      return lines
        .map((old, i) => (i === index ? line + (old.endsWith("\r") ? "\r" : "") : old))
        .join("\n");
    },
  };
}

export const blockTemplates = [
  {
    label: "建筑方块",
    hint: "石质 · 不透明",
    texture: "stone",
    category: "construction",
    light: 0,
  },
  { label: "矿石", hint: "矿物 · 自然分类", texture: "diamond_ore", category: "nature", light: 0 },
  {
    label: "发光方块",
    hint: "亮度 15 · 萤石",
    texture: "glowstone",
    category: "construction",
    light: 15,
  },
];

export function newBlock(identifier: string, index: number) {
  const template = blockTemplates[index]!;
  return {
    format_version: TARGET_FORMAT_VERSION,
    "minecraft:block": {
      description: { identifier, menu_category: { category: template.category } },
      components: {
        "minecraft:geometry": "minecraft:geometry.full_block",
        "minecraft:material_instances": {
          "*": { texture: template.texture, render_method: "opaque" },
        },
        "minecraft:destructible_by_mining": { seconds_to_destroy: 1.5 },
        "minecraft:destructible_by_explosion": { explosion_resistance: 6 },
        ...(template.light ? { "minecraft:light_emission": template.light } : {}),
      },
    },
  };
}

export const lootTemplates = [
  { label: "固定掉落", hint: "抽取一次，掉落一件" },
  { label: "随机掉落", hint: "按权重选择两种物品之一" },
  { label: "空表", hint: "不产生掉落" },
];

export function newPool(item = "minecraft:stone", random = false) {
  return {
    rolls: 1,
    entries: [
      { type: "item", name: item, weight: random ? 3 : 1 },
      ...(random ? [{ type: "item", name: "minecraft:diamond", weight: 1 }] : []),
    ],
  };
}

export function tablePaths(snapshot: VfsSnapshot) {
  return Object.keys(snapshot.files)
    .filter((path) => /^BP\/loot_tables\/.+\.json$/i.test(path))
    .sort();
}

export function linkedBlocks(snapshot: VfsSnapshot, path: string) {
  return Object.keys(snapshot.files).filter(
    (file) =>
      /^BP\/blocks\/.+\.json$/i.test(file) &&
      blockInfo(readJson(snapshot, file) ?? {}).components["minecraft:loot"] === path.slice(3),
  );
}
