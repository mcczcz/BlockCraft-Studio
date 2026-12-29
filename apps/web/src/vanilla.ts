import { VirtualFileSystem, type VfsSnapshot } from "@mc-studio/bedrock";
import { useEffect, useState, useMemo } from "react";
import { type RecipeKind, defaultStation, recipeStationTags } from "@mc-studio/bedrock";
import type { LibraryId } from "./components/resourceImpact.js";

interface Catalog {
  names: Record<string, [string, string]>;
  icons: Record<string, string>;
  lang: Record<string, [string, string]>;
}
export interface VanillaAssets extends Catalog {
  textures: Record<string, string>;
}
export interface VanillaDocument {
  format_version: string;
  [key: string]: unknown;
}
const definitionKinds = [
  "biomes", "blocks", "entities", "loot_tables", "voxel_shapes", "spawn_rules", "trading",
  "animation_controllers", "animations", "atmospherics", "attachables", "legacy_biomes",
  "block_sounds", "color_grading", "client_entities", "fogs", "lighting", "geometries",
  "particles", "render_controllers", "sound_events", "music", "sound_definitions",
  "language_lists", "texture_sets", "flipbooks", "texture_atlases", "texture_list",
  "ui_documents", "ui_definitions", "water_settings",
] as const satisfies readonly LibraryId[];
type DefinitionKind = (typeof definitionKinds)[number];
export function hasVanillaDefinitions(kind: LibraryId): kind is DefinitionKind {
  return definitionKinds.some((id) => id === kind);
}
export type PackKind = "items" | "recipes" | "textures" | DefinitionKind;
export type Template = {
  path: string;
  id: string;
  name: string;
  texture: string;
  type: string;
  keywords?: string;
  doc?: Record<string, unknown> | unknown[];
};
// Version of the bundled sample files, independent of the user's project.
export const vanillaSource = { directory: "26.70", tag: "v1.26.70.3" };
const root = "/vanilla/" + vanillaSource.directory + "/";
async function read<T>(name: string): Promise<T> {
  const response = await fetch(root + name + ".json");
  if (!response.ok) throw new Error("无法加载原版模板包");
  return response.json();
}
type PackDocuments = Record<string, VanillaDocument>;
let recipePack: Promise<PackDocuments> | undefined;
function recipes() {
  recipePack ??= read<PackDocuments>("recipes").catch((error) => {
    recipePack = undefined;
    throw error;
  });
  return recipePack;
}

// Use the current Bedrock sample pack for the vanilla stations supported by each recipe type.
export function useVanillaStationTags(kind: RecipeKind) {
  const [docs, setDocs] = useState<PackDocuments>();
  useEffect(() => {
    let active = true;
    recipes().then(
      (data) => {
        if (active) setDocs(data);
      },
      () => {
        /* Project and manual tags remain available. */
      },
    );
    return () => {
      active = false;
    };
  }, []);
  return useMemo(
    () =>
      new Set([
        defaultStation(kind),
        ...Object.values(docs ?? {}).flatMap((doc) => recipeStationTags(doc, kind)),
      ]),
    [docs, kind],
  );
}

let cache: Promise<VanillaAssets> | undefined;
export function useVanilla(enabled = true) {
  const [assets, setAssets] = useState<VanillaAssets>();
  const [error, setError] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    let current = true;
    cache ??= Promise.all([
      read<Catalog>("catalog"),
      read<Record<string, string>>("textures"),
    ]).then(([catalog, textures]) => ({ ...catalog, textures }));
    cache.then(
      (data) => {
        if (current) setAssets(data);
      },
      () => {
        cache = undefined;
        if (current) setError(true);
      },
    );
    return () => {
      current = false;
    };
  }, [enabled]);
  return { assets, error };
}

const legacy: Record<string, string> = {
  appleEnchanted: "enchanted_golden_apple",
  muttonRaw: "mutton",
  muttonCooked: "cooked_mutton",
};
export const texturePath = (key: string) => "RP/textures/" + key + ".png";
export function textureFor(assets: VanillaAssets, snapshot: VfsSnapshot, key: string) {
  if (!key) return undefined;
  const entry = snapshot.files[texturePath(key)];
  return entry?.kind === "binary" ? entry.base64 : assets.textures[key];
}
export async function templates(kind: PackKind, assets?: VanillaAssets): Promise<Template[]> {
  if (hasVanillaDefinitions(kind)) {
    const rows = await read<Omit<Template, "texture">[]>("definitions/" + kind);
    return rows.map((row) => ({ ...row, texture: "" }));
  }
  if (!assets) throw new Error("无法读取原版贴图。");
  if (kind === "textures") {
    const labels = new Map<string, string>();
    for (const [name, key] of Object.values(assets.names))
      if (key && !labels.has(key)) labels.set(key, name);
    return Object.keys(assets.textures).map((texture) => ({
      texture,
      id: texture,
      name: labels.get(texture) ?? texture.split("/").at(-1)!,
      path: texturePath(texture),
      type: texture.startsWith("items/") ? "物品贴图" : "方块贴图",
    }));
  }
  const docs = await (kind === "recipes" ? recipes() : read<PackDocuments>(kind));
  const labels: Record<string, string> = {
    shaped: "有序合成",
    shapeless: "无序合成",
    furnace: "熔炼",
    brewing_mix: "酿造",
    brewing_container: "酿造",
    smithing_transform: "锻造",
    smithing_trim: "锻造",
  };
  return Object.entries(docs).map(([file, doc]) => {
    const key = Object.keys(doc).find((k) => k.startsWith("minecraft:"))!;
    const body = doc[key] as {
      description: { identifier: string };
      result?: unknown;
      output?: unknown;
    };
    const id = body.description.identifier;
    const result = body.result ?? body.output;
    const output = Array.isArray(result) ? result[0] : result;
    const short = id.replace(/^minecraft:/, "");
    const target = typeof output === "string" ? output : output?.item;
    const [name, texture] = assets.names[
      String(target ?? legacy[short] ?? short).replace(/^minecraft:/, "")
    ] ??
      assets.names[short] ?? [short, ""];
    return {
      path: "BP/" + kind + "/" + file,
      id,
      doc,
      name: kind === "items" ? (assets.lang[short]?.[0] ?? name) : name,
      texture,
      type:
        kind === "items" ? "物品" : (labels[key.slice("minecraft:recipe_".length)] ?? "特殊配方"),
    };
  });
}

// Assemble the selected files on a private snapshot so a conflict cannot leave a partial import.
export function addTemplate(
  snapshot: VfsSnapshot,
  template: Template,
  assets: VanillaAssets | undefined,
  namespace: string,
) {
  const vfs = VirtualFileSystem.fromSnapshot(snapshot);
  const { path, doc, id, texture } = template;
  if (vfs.has(path)) throw new Error("项目已有同名文件 " + path + "，请先检查该文件。");
  if (doc && (Array.isArray(doc) || !doc["minecraft:item"])) {
    vfs.writeJson(path, doc);
    return vfs.toSnapshot();
  }
  if (!assets) throw new Error("无法读取原版贴图。");
  function addImage(key: string) {
    const file = texturePath(key);
    const png = assets?.textures[key];
    if (png && !vfs.has(file)) vfs.writeBase64(file, png);
  }
  if (!doc) {
    addImage(texture);
    return vfs.toSnapshot();
  }
  const copy = structuredClone(doc);
  const body = copy["minecraft:item"] as { components?: Record<string, unknown> };
  const components = (body.components ??= {});
  const short = id.slice(10);
  const icon = components["minecraft:icon"] as { textures?: Record<string, string> } | undefined;
  const slots = icon?.textures ?? {};
  const atlasPath = "RP/textures/item_texture.json";
  const atlas: {
    texture_data: Record<string, { textures: string | string[] }>;
    resource_pack_name?: string;
    texture_name?: string;
  } = vfs.readJson<{ texture_data: Record<string, { textures: string | string[] }> }>(
    atlasPath,
  ) ?? { resource_pack_name: namespace, texture_name: "atlas.items", texture_data: {} };
  if (!atlas.texture_data) throw new Error("请先修复 item_texture.json 的 texture_data。");
  if (!icon && texture) {
    const customKey = namespace + "_vanilla_" + short;
    slots.default = customKey;
    components["minecraft:icon"] = { textures: slots };
  }
  for (const [slot, key] of Object.entries(slots)) {
    const source = assets.icons[key] ?? (slot === "default" ? texture : "");
    if (!source) continue;
    const existing = atlas.texture_data[key];
    if (existing && existing.textures !== "textures/" + source)
      throw new Error("图标键 " + key + " 已用于其他贴图，请先处理重名。");
    addImage(source);
    atlas.texture_data[key] ??= { textures: "textures/" + source };
  }
  if (Object.keys(slots).length) vfs.writeJson(atlasPath, atlas);
  const display = components["minecraft:display_name"] as { value?: string } | undefined;
  const langKey = display?.value ?? "item." + id + ".name";
  if (!display) components["minecraft:display_name"] = { value: langKey };
  const names = assets.lang[short];
  for (const [index, locale] of ["zh_CN", "en_US"].entries()) {
    const file = "RP/texts/" + locale + ".lang";
    const content = vfs.readText(file) ?? "";
    if (!content.split("\n").some((line) => line.startsWith(langKey + "=")))
      vfs.writeText(
        file,
        content +
          (content && !content.endsWith("\n") ? "\n" : "") +
          langKey +
          "=" +
          (names?.[index] ?? template.name) +
          "\n",
      );
  }
  vfs.writeJson(path, copy);
  return vfs.toSnapshot();
}
