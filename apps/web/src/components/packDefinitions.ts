import { projectFormatVersion, type VfsSnapshot } from "@mc-studio/bedrock";
import { applyEdits, modify, parse, type ParseError, type JSONPath } from "jsonc-parser";
import { audioType } from "./AudioPreview.js";
import { behaviorBiome, biomeFields, clientBiome } from "./biomeFields.js";
import { isRow, obj, str, type Row } from "./blockLoot.js";
import {
  animationControllers,
  attachable,
  attachableDescription,
  defaultController,
  defaultRender,
  renderControllers,
  soundDefinitions,
  soundEvent,
} from "./controllerFields.js";
import { definition, packLabels, type PackKind, type Suggestions } from "./packFields.js";
import { particleFields, particleTemplate } from "./particleFields.js";
import {
  additionalPackDocs,
  additionalPackFields,
  additionalRoot,
} from "./additionalPackFields.js";

const learn = "https://learn.microsoft.com/en-us/minecraft/creator/";
export function packDocs(kind: PackKind, client: boolean) {
  switch (kind) {
    case "attachables":
      return (
        learn +
        "reference/content/attachablereference/examples/attachabledefinitions/attachable?view=minecraft-bedrock-stable"
      );
    case "particles":
      return "https://bedrock.dev/docs/stable/Particles";
    case "biomes":
      return "https://bedrock.dev/docs/stable/" + (client ? "Client%20Biomes" : "Biomes");
    case "animation_controllers":
      return learn + "documents/animations/animationcontroller?view=minecraft-bedrock-stable";
    case "render_controllers":
      return learn + "documents/animations/animationrendercontroller?view=minecraft-bedrock-stable";
    case "sound_definitions":
      return "https://github.com/Mojang/bedrock-samples/blob/main/resource_pack/sounds/sound_definitions.json";
    default:
      return (
        additionalPackDocs[kind] ??
        "https://learn.microsoft.com/en-us/minecraft/creator/documents/comprehensivepackcontents"
      );
  }
}

export function parseDocument(source: string) {
  const errors: ParseError[] = [];
  const doc: unknown = parse(source, errors, { allowTrailingComma: true });
  return errors.length ? undefined : doc;
}

export function editDocument(source: string, path: JSONPath, value: unknown) {
  return applyEdits(
    source,
    modify(source, path, value, {
      formattingOptions: {
        tabSize: 2,
        insertSpaces: true,
        eol: source.includes("\r\n") ? "\r\n" : "\n",
      },
    }),
  );
}

export function packRoot(kind: PackKind, client: boolean) {
  switch (kind) {
    case "attachables":
      return "minecraft:attachable";
    case "particles":
      return "particle_effect";
    case "biomes":
      return client ? "minecraft:client_biome" : "minecraft:biome";
    case "render_controllers":
    case "animation_controllers":
    case "sound_definitions":
      return kind;
    default:
      return additionalRoot(kind) ?? "";
  }
}

export function packFields(kind: PackKind, client: boolean, doc: Row) {
  switch (kind) {
    case "attachables":
      return attachable;
    case "particles":
      return particleFields;
    case "biomes":
      return biomeFields(client);
    case "animation_controllers":
      return animationControllers(client);
    case "render_controllers":
      return renderControllers;
    case "sound_definitions":
      return legacySounds(doc) ? soundDefinitions : definition(kind, soundDefinitions);
    default:
      return additionalPackFields(kind, client, documentRoot(kind, client, doc));
  }
}

export const legacySounds = (doc: Row) =>
  !Object.hasOwn(doc, "sound_definitions") && !Object.hasOwn(doc, "format_version");
export const lineFiles = new Set<PackKind>(["functions", "behavior_texts"]);
export const arrayFiles = new Set<PackKind>(["flipbooks", "texture_list", "language_lists"]);
function documentRoot(kind: PackKind, client: boolean, doc?: Row) {
  if (kind === "dimensions" && doc?.["minecraft:dimension_type"]) return "minecraft:dimension_type";
  if (kind === "jigsaw" && doc?.["minecraft:jigsaw_structure"]) return "minecraft:jigsaw_structure";
  return packRoot(kind, client);
}

export function packInfo(file: string, doc: Row | undefined, kind: PackKind) {
  const client = /^RP\//i.test(file);
  const root = documentRoot(kind, client, doc);
  const body =
    doc && ((kind === "sound_definitions" && legacySounds(doc)) || !root) ? doc : doc?.[root];
  const row = obj(body);
  let ids = [str(obj(row.description).identifier) || str(row.identifier)].filter(Boolean);
  if (
    [
      "sound_definitions",
      "animations",
      "animation_controllers",
      "render_controllers",
      "block_sounds",
      "music",
    ].includes(kind)
  )
    ids = Object.keys(row);
  if (kind === "texture_atlases") ids = Object.keys(obj(row.texture_data));
  if (kind === "geometries" && Array.isArray(body))
    ids = body.map((g) => str(obj(obj(g).description).identifier)).filter(Boolean);
  if (kind === "dialogue" && Array.isArray(row.scenes))
    ids = row.scenes.map((scene) => str(obj(scene).scene_tag)).filter(Boolean);
  if (kind === "aim_categories" && Array.isArray(row.categories))
    ids = row.categories.map((c) => str(obj(c).name)).filter(Boolean);
  if (kind === "manifests") ids = [str(obj(row.header).name)];
  const title =
    (ids[0] || file.split("/").pop()!) + (ids.length > 1 ? " 等 " + ids.length + " 项" : "");
  const detail = (client ? "资源包" : "行为包") + " · " + packLabels[kind];
  const valid = arrayFiles.has(kind)
    ? Array.isArray(doc?.__array)
    : kind === "geometries"
      ? Array.isArray(body)
      : isRow(body);
  return {
    file,
    doc,
    title,
    detail,
    ids,
    valid,
    keywords: [file, detail, ...ids].join(" ").toLowerCase(),
  };
}
export const soundFile = "RP/sounds/sound_definitions.json";
export function newPackFile(
  kind: PackKind,
  client: boolean,
  namespace: string,
  name: string,
  audio: string,
  files: VfsSnapshot["files"],
  terrain = false,
): { path: string; id: string; doc: Row | unknown[] } {
  const prefix = client ? "RP/" : "BP/";
  const root = packRoot(kind, client);
  const id = namespace + ":" + name;
  const short = namespace + "." + name;
  const description = { identifier: id };
  switch (kind) {
    case "attachables":
      return {
        path: prefix + "attachables/" + name + ".json",
        id,
        doc: {
          format_version: "1.10.0",
          [root]: { description: { ...description, ...attachableDescription } },
        },
      };
    case "particles":
      return {
        path: prefix + "particles/" + name + ".particle.json",
        id,
        doc: {
          format_version: "1.10.0",
          [root]: {
            ...particleTemplate,
            description: { ...description, ...particleTemplate.description },
          },
        },
      };
    case "biomes":
      return {
        path: prefix + "biomes/" + name + (client ? ".client_biome.json" : ".biome.json"),
        id,
        doc: {
          format_version: projectFormatVersion({ files }, client ? "RP" : "BP"),
          [root]: { description, components: client ? clientBiome : behaviorBiome },
        },
      };
    case "animation_controllers":
    case "render_controllers": {
      const animation = kind === "animation_controllers";
      const key = (animation ? "controller.animation." : "controller.render.") + short;
      return {
        path: prefix + kind + "/" + name + "." + kind + ".json",
        id: key,
        doc: {
          format_version: animation ? "1.17.30" : "1.8.0",
          [root]: { [key]: animation ? defaultController : defaultRender },
        },
      };
    }
    case "sound_definitions":
      return {
        path: soundFile,
        id: short,
        doc: {
          format_version: projectFormatVersion({ files }, "RP"),
          [root]: { [short]: { ...soundEvent, sounds: [audio || "sounds/" + name] } },
        },
      };
    case "dialogue":
      return {
        path: "BP/dialogue/" + name + ".json",
        id: name,
        doc: {
          format_version: "1.17",
          [root]: { scenes: [{ scene_tag: name, npc_name: name, text: "", buttons: [] }] },
        },
      };
    case "cameras":
      return {
        path: "BP/cameras/presets/" + name + ".json",
        id,
        doc: {
          format_version: "1.21.0",
          [root]: { identifier: id, inherit_from: "minecraft:free" },
        },
      };
    case "ui_documents":
      return {
        path: "RP/ui/" + name + ".json",
        id: name,
        doc: { namespace: name, main: { type: "panel", controls: [] } },
      };
    case "texture_atlases":
      return {
        path: "RP/textures/" + (terrain ? "terrain" : "item") + "_texture.json",
        id: name,
        doc: {
          resource_pack_name: namespace,
          texture_name: terrain ? "atlas.terrain" : "atlas.items",
          texture_data: {
            [name]: { textures: "textures/" + (terrain ? "blocks/" : "items/") + name },
          },
        },
      };
    case "block_sounds":
      return { path: "RP/blocks.json", id, doc: { [id]: { textures: name, sound: "stone" } } };
    case "sound_events":
      return {
        path: "RP/sounds.json",
        id: name,
        doc: { block_sounds: { [name]: { events: {} } } },
      };
    case "music":
      return {
        path: "RP/sounds/music_definitions.json",
        id: name,
        doc: { [name]: { event_name: short, min_delay: 60, max_delay: 180 } },
      };
    case "flipbooks":
      return {
        path: "RP/textures/flipbook_textures.json",
        id: name,
        doc: [
          { flipbook_texture: "textures/blocks/" + name, atlas_tile: name, ticks_per_frame: 1 },
        ],
      };
    case "texture_list":
      return {
        path: "RP/textures/texture_list.json",
        id: "textures/" + name,
        doc: ["textures/" + name],
      };
    case "language_lists":
      return { path: prefix + "texts/languages.json", id: name, doc: [name] };
    case "ticks":
      return { path: "BP/functions/tick.json", id: name, doc: { values: [name] } };
    case "ui_definitions":
      return {
        path: "RP/ui/_ui_defs.json",
        id: "ui/" + name + ".json",
        doc: { ui_defs: ["ui/" + name + ".json"] },
      };
    case "legacy_biomes":
      return {
        path: "RP/biomes_client.json",
        id,
        doc: { biomes: { [id]: { water_surface_color: "#44AFF5" } } },
      };
    case "item_catalog":
      return {
        path: "BP/item_catalog/crafting_item_catalog.json",
        id,
        doc: {
          format_version: "1.21.60",
          [root]: { categories: [{ category_name: "items", groups: [{ items: [id] }] }] },
        },
      };
    case "texture_sets":
      return {
        path: "RP/textures/" + name + ".texture_set.json",
        id: name,
        doc: {
          format_version: "1.21.30",
          [root]: { color: name, metalness_emissive_roughness: [0, 0, 255] },
        },
      };
    case "animations":
      return {
        path: prefix + "animations/" + name + ".animation.json",
        id: "animation." + short,
        doc: {
          format_version: "1.8.0",
          animations: {
            ["animation." + short]: {
              animation_length: 1,
              ...(client ? { bones: {} } : { timeline: {} }),
            },
          },
        },
      };
    case "geometries":
      return {
        path: "RP/models/" + (terrain ? "blocks/" : "entity/") + name + ".geo.json",
        id: "geometry." + short,
        doc: {
          format_version: "1.12.0",
          [root]: [
            {
              description: {
                identifier: "geometry." + short,
                texture_width: 64,
                texture_height: 64,
              },
              bones: [{ name: "root", pivot: [0, 0, 0], cubes: [] }],
            },
          ],
        },
      };
    case "client_entities":
      return {
        path: "RP/entity/" + name + ".entity.json",
        id,
        doc: {
          format_version: "1.10.0",
          [root]: {
            description: {
              ...description,
              ...attachableDescription,
              textures: { default: "textures/entity/" + name },
              geometry: { default: "geometry." + short },
            },
          },
        },
      };
    case "client_items":
      return {
        path: "RP/items/" + name + ".json",
        id,
        doc: {
          format_version: "1.10.0",
          [root]: { description, components: { "minecraft:icon": name } },
        },
      };
    case "aim_presets":
      return {
        path: "BP/cameras/presets/" + name + "_aim_assist_preset.json",
        id,
        doc: {
          format_version: projectFormatVersion({ files }),
          [root]: {
            identifier: id,
            default_item_settings: "default",
            hand_settings: "default",
            item_settings: {},
          },
        },
      };
    case "aim_categories":
      return {
        path: "BP/cameras/presets/categories.json",
        id,
        doc: {
          format_version: projectFormatVersion({ files }),
          [root]: { categories: [{ name: id, priorities: {} }] },
        },
      };
    case "functions":
      return {
        path: "BP/functions/" + name + ".mcfunction",
        id: name,
        doc: { source: "# " + name + "\n" },
      };
    case "behavior_texts":
      return { path: "BP/texts/" + name + ".lang", id: name, doc: { source: "" } };
    case "materials":
      return {
        path: "RP/materials/" + name + ".material",
        id: name,
        doc: { materials: { version: "1.0.0", [name + ":entity_alphatest"]: {} } },
      };
    case "manifests":
      throw new Error("包清单由项目设置创建");
    default: {
      const dirs = {
        voxel_shapes: "BP/shapes",
        block_culling: "RP/block_culling",
        fogs: "RP/fogs",
        lighting: "RP/lighting",
        atmospherics: "RP/atmospherics",
        color_grading: "RP/color_grading",
        water_settings: "RP/water",
        processors: "BP/worldgen/processors",
        pools: "BP/worldgen/template_pools",
        jigsaw: "BP/worldgen/structures",
        structure_sets: "BP/worldgen/structure_sets",
        dimensions: "BP/dimensions",
      };
      const schema = additionalPackFields(kind, client, root);
      const data = obj(schema.initial);
      const base = obj(schema.fields?.[root]?.initial);
      const body: Row = { ...base, description };
      if (kind === "jigsaw") body.start_pool = id;
      if (kind === "structure_sets") body.structures = [{ structure: id, weight: 1 }];
      if (kind === "block_culling")
        body.rules = [
          { geometry_part: { bone: "root", cube: 0, face: "north" }, direction: "north" },
        ];
      if (kind === "lighting") body.ambient = { color: "#FFFFFF", illuminance: 0.02 };
      if (kind === "color_grading") body.color_grading = { midtones: { gain: [1, 1, 1] } };
      if (kind === "water_settings")
        body.particle_concentrations = { chlorophyll: 0, suspended_sediment: 0, cdom: 0 };
      if (kind === "atmospherics") body.rayleigh_strength = { "0.0": 1, "1.0": 1 };
      return {
        path: dirs[kind] + "/" + name + ".json",
        id,
        doc: { format_version: data.format_version ?? projectFormatVersion({ files }, dirs[kind].startsWith("RP/") ? "RP" : "BP"), [root]: body },
      };
    }
  }
}

export function projectAudio(paths: string[]) {
  return paths
    .filter((path) => /^RP\/sounds\//i.test(path) && audioType(path))
    .map((path) => ({ path, name: path.slice(3, path.lastIndexOf(".")) }));
}

export function resourceChoices(files: VfsSnapshot["files"], type: Suggestions) {
  const result = new Set<string>();
  for (const [path, file] of Object.entries(files)) {
    if (type === "functions" && /^BP\/functions\/.+\.mcfunction$/i.test(path))
      result.add(path.slice(13, -11));
    if (
      type === "screens" &&
      /^RP\/ui\/.+\.json$/i.test(path) &&
      !/^RP\/ui\/_(?:ui_defs|global_variables)\.json$/i.test(path)
    ) result.add(path.slice(3));
    if (type === "structures" && /^BP\/structures\/.+\.mcstructure$/i.test(path)) {
      const name = path.slice(14, -12);
      result.add(name.includes("/") ? name.replace("/", ":") : "mystructure:" + name);
    }
    if (type === "textures" && /^RP\/textures\/.+\.(png|tga|jpg)$/i.test(path))
      result.add(path.slice(3, path.lastIndexOf(".")));
    if (file.kind !== "text" || !path.endsWith(".json")) continue;
    const dir = path.split("/")[1];
    if (type === "geometry" && dir === "models") {
      const geometries = obj(parseDocument(file.content))["minecraft:geometry"];
      if (Array.isArray(geometries))
        for (const geo of geometries) result.add(str(obj(obj(geo).description).identifier));
    } else if (type === "items" && dir === "items") {
      result.add(
        str(obj(obj(obj(parseDocument(file.content))["minecraft:item"]).description).identifier),
      );
    } else if (type === "animations" && dir === "animations") {
      for (const key of Object.keys(obj(obj(parseDocument(file.content)).animations)))
        result.add(key);
    } else if (
      (type === "animations" && dir === "animation_controllers") ||
      (type === "render" && dir === "render_controllers") ||
      (type === "particles" && dir === "particles") ||
      (type === "sounds" && path === soundFile) ||
      (type === "biomes" && dir === "biomes")
    ) {
      const kind = type === "sounds" ? "sound_definitions" : (dir as PackKind);
      for (const id of packInfo(path, obj(parseDocument(file.content)), kind).ids) result.add(id);
    }
  }
  return [...result].filter(Boolean).sort();
}
