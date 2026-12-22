import { TARGET_FORMAT_VERSION } from "./constants.js";
import type { VirtualFileSystem } from "./vfs.js";

export const recipeKinds = {
  shaped: "minecraft:recipe_shaped",
  shapeless: "minecraft:recipe_shapeless",
  furnace: "minecraft:recipe_furnace",
} as const;
export type RecipeKind = keyof typeof recipeKinds;
export interface Recipe {
  kind: RecipeKind;
  identifier: string;
  slots: string[];
  output: string;
  count: number;
  stations: string[];
}

export interface RecipeStation {
  id: string;
  label: string;
}

export function defaultStation(kind: RecipeKind) {
  return kind === "furnace" ? "furnace" : "crafting_table";
}

export function recipeStationTags(file: unknown, kind: RecipeKind): string[] {
  if (!object(file)) return [];
  const body = file[recipeKinds[kind]];
  if (!object(body) || !Array.isArray(body.tags)) return [];
  return body.tags.filter(
    (tag): tag is string => typeof tag === "string" && !!tag.trim() && tag !== "deprecated",
  );
}

/** A recipe matches a station by tag. Different blocks can share the same tag. */
export function listRecipeStations(vfs: VirtualFileSystem, kind: RecipeKind): RecipeStation[] {
  const entries = new Map<string, Set<string>>();
  const names = new Map<string, string>();
  for (const locale of ["en_US", "zh_CN"]) {
    const lines = vfs.readText("RP/texts/" + locale + ".lang")?.split(/\r?\n/) ?? [];
    for (const line of lines) {
      const [key, label] = line.split("##")[0]!.split(/=(.*)/);
      if (key && label?.trim()) names.set(key.trim(), label.trim());
    }
  }
  function add(tag: unknown, label?: string) {
    if (typeof tag !== "string" || !tag.trim() || tag === "deprecated") return;
    const id = tag.trim();
    const labels = entries.get(id) ?? new Set<string>();
    const name = label ?? names.get("recipe." + id + ".name") ?? names.get("tile." + id + ".name");
    if (name && name !== id) labels.add(name);
    entries.set(id, labels);
  }
  for (const path of vfs.listFiles("BP/")) {
    if (!isRecipeFilePath(path) && !/^BP\/blocks\/.+\.json$/i.test(path)) continue;
    let file: unknown;
    try {
      file = vfs.readJson(path);
    } catch {
      continue;
    }
    if (!object(file)) continue;
    if (isRecipeFilePath(path)) {
      for (const tag of recipeStationTags(file, kind)) add(tag);
      continue;
    }
    const block = file["minecraft:block"];
    if (!object(block)) continue;
    const id = object(block.description) ? block.description.identifier : undefined;
    const components = object(block.components) ? block.components : {};
    function collect(parts: JsonObject) {
      const display = parts["minecraft:display_name"] ?? components["minecraft:display_name"];
      const blockName =
        typeof display === "string" ? display : object(display) ? display.value : undefined;
      for (const [key, station] of Object.entries(parts)) {
        if (!object(station)) continue;
        let tags: unknown;
        if (kind === "furnace") {
          // Script components may explicitly publish their smelting tags.
          tags = station.furnace_tags ?? station.smelting_tags;
          if (tags === undefined && key.split(":").at(-1)?.endsWith("furnace"))
            tags = station.recipe_tags;
        } else if (key === "minecraft:crafting_table" || !key.startsWith("minecraft:")) {
          tags = station.crafting_tags;
        }
        if (!Array.isArray(tags)) continue;
        const title = station.table_name ?? blockName;
        const label =
          typeof title === "string" && title
            ? (names.get(title) ?? title)
            : typeof id === "string"
              ? (names.get("tile." + id + ".name") ?? names.get("block." + id + ".name") ?? id)
              : undefined;
        for (const tag of tags) add(tag, label);
      }
    }
    collect(components);
    if (Array.isArray(block.permutations))
      for (const p of block.permutations)
        if (object(p) && object(p.components)) collect(p.components);
  }
  return Array.from(entries, ([id, labels]) => ({ id, label: [...labels].join("、") || id }));
}

export function isRecipeFilePath(path: string | null): path is string {
  return !!path && /^BP\/recipes\/.+\.json$/i.test(path);
}

export function emptyRecipe(namespace: string, output = ""): Recipe {
  return {
    kind: "shaped",
    identifier: namespace + ":" + (output.split(":")[1] ?? ""),
    slots: Array(9).fill(""),
    output,
    count: 1,
    stations: [defaultStation("shaped")],
  };
}

type JsonObject = Record<string, unknown>;
function object(value: unknown): value is JsonObject {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
function simpleItem(value: unknown, allowCount = false) {
  if (
    !object(value) ||
    typeof value.item !== "string" ||
    Object.keys(value).some((k) => k !== "item" && !(allowCount && k === "count"))
  )
    throw new Error("包含标签、数据值或特殊材料，请用 JSON 编辑。");
  const count = value.count ?? 1;
  if (typeof count !== "number" || !Number.isInteger(count) || count < 1 || count > 64)
    throw new Error("物品数量无效。");
  return { item: value.item, count };
}

export function readRecipe(raw: string): Recipe {
  const file = JSON.parse(raw) as JsonObject;
  const kind = (Object.keys(recipeKinds) as RecipeKind[]).find((k) => file[recipeKinds[k]]);
  if (!kind || Object.keys(file).filter((k) => k.startsWith("minecraft:recipe_")).length !== 1)
    throw new Error("该配方类型请用 JSON 编辑。");
  const body = file[recipeKinds[kind]];
  if (
    !object(body) ||
    !object(body.description) ||
    typeof body.description.identifier !== "string" ||
    !Array.isArray(body.tags) ||
    !body.tags.every((t) => typeof t === "string")
  )
    throw new Error("请在 JSON 中检查配方描述和工作站。");
  const recipe = emptyRecipe("");
  recipe.kind = kind;
  recipe.identifier = body.description.identifier;
  recipe.stations = body.tags;
  if (kind === "furnace") {
    if (typeof body.input !== "string" || typeof body.output !== "string")
      throw new Error("复杂熔炼配方请用 JSON 编辑。");
    recipe.slots[0] = body.input;
    recipe.output = body.output;
    return recipe;
  }
  const result = simpleItem(body.result, true);
  recipe.output = result.item;
  recipe.count = result.count;
  if (kind === "shaped") {
    const { pattern, key } = body;
    if (!Array.isArray(pattern) || !object(key) || pattern.length > 3)
      throw new Error("无效的合成图案。");
    pattern.forEach((row, y) => {
      if (typeof row !== "string" || row.length > 3) throw new Error("合成图案超出九宫格。");
      for (let x = 0; x < row.length; x++) {
        const symbol = row.charAt(x);
        if (symbol !== " ") recipe.slots[y * 3 + x] = simpleItem(key[symbol]).item;
      }
    });
  } else {
    if (!Array.isArray(body.ingredients)) throw new Error("无效的材料列表。");
    let i = 0;
    for (const ingredient of body.ingredients) {
      const { item, count } = simpleItem(ingredient, true);
      if (i + count > 9) throw new Error("材料超过九格，请用 JSON 编辑。");
      for (let n = 0; n < count; n++) recipe.slots[i++] = item;
    }
  }
  return recipe;
}

function shapedPattern(slots: string[]) {
  const symbols = new Map<string, string>();
  const key: Record<string, { item: string }> = {};
  let left = 2,
    right = 0,
    top = 2,
    bottom = 0;
  const grid = slots.map((item, i) => {
    if (!item) return " ";
    left = Math.min(left, i % 3);
    right = Math.max(right, i % 3);
    top = Math.min(top, Math.floor(i / 3));
    bottom = Math.max(bottom, Math.floor(i / 3));
    const symbol = symbols.get(item) ?? String.fromCharCode(65 + symbols.size);
    symbols.set(item, symbol);
    key[symbol] = { item };
    return symbol;
  });
  const pattern = [];
  for (let y = top; y <= bottom; y++)
    pattern.push(grid.slice(3 * y + left, 3 * y + right + 1).join(""));
  return { pattern, key };
}

export function recipeDocument(recipe: Recipe, original?: string) {
  const { kind, identifier, slots, output, count, stations } = recipe;
  const type = recipeKinds[kind];
  const file: JsonObject = original
    ? JSON.parse(original)
    : { format_version: TARGET_FORMAT_VERSION };
  const body = (file[type] ?? {}) as JsonObject;
  body.description = { ...(body.description as JsonObject), identifier };
  body.tags = stations;
  if (kind === "furnace") {
    Object.assign(body, { input: slots[0], output });
  } else {
    if (kind === "shaped") Object.assign(body, shapedPattern(slots));
    else body.ingredients = slots.filter(Boolean).map((item) => ({ item }));
    body.result = { item: output, count };
  }
  file[type] = body;
  return file;
}

export const recipeItemId = /^[a-z0-9_.-]+:[a-z0-9_./-]+$/;
export function writeRecipe(
  vfs: VirtualFileSystem,
  recipe: Recipe,
  path?: string,
  template?: string,
) {
  const { identifier, kind, slots, output, count, stations } = recipe;
  if (!/^[a-z0-9_.-]+:[a-z0-9_.-]+$/.test(identifier))
    throw new Error("请填写配方 ID，例如 myteam:ruby_sword。");
  if (!recipeItemId.test(output)) throw new Error("请选择产物或填写有效的物品 ID。");
  const inputs = kind === "furnace" ? slots.slice(0, 1) : slots.filter(Boolean);
  if (!inputs.length || inputs.some((id) => !recipeItemId.test(id)))
    throw new Error("请放入有效的合成材料。");
  if (!stations.some((tag) => tag !== "deprecated")) throw new Error("请至少选择一种工作站。");
  if (stations.some((tag) => !tag.trim() || tag !== tag.trim()))
    throw new Error("工作站标签不能为空或含首尾空格。");
  if (new Set(stations).size !== stations.length) throw new Error("请移除重复的工作站标签。");
  if (!Number.isInteger(count) || count < 1 || count > 64)
    throw new Error("产出数量应为 1–64 的整数。");
  const target = path ?? "BP/recipes/" + identifier.split(":")[1] + ".json";
  if (!path && vfs.has(target)) throw new Error("同名文件已存在，请换一个配方 ID。");
  if (path && (!isRecipeFilePath(path) || readRecipe(vfs.readText(path) ?? "").kind !== kind))
    throw new Error("请重新打开原配方。");
  for (const other of vfs.listFiles("BP/recipes/")) {
    if (other === target || !isRecipeFilePath(other)) continue;
    let file: Record<string, { description?: { identifier?: string } }>;
    try {
      file = vfs.readJson(other) ?? {};
    } catch {
      continue;
    }
    if (
      Object.entries(file).some(
        ([key, value]) =>
          key.startsWith("minecraft:recipe_") && value?.description?.identifier === identifier,
      )
    )
      throw new Error("该配方 ID 已在 " + other + " 中使用。");
  }
  vfs.writeJson(target, recipeDocument(recipe, path ? vfs.readText(path) : template));
  return target;
}
