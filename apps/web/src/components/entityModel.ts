import { VirtualFileSystem, type VfsSnapshot } from "@mc-studio/bedrock";
import { parse, type ParseError } from "jsonc-parser";
import { type Row, obj, isRow, str, rows } from "./blockLoot.js";
import { surface } from "./pixelDrawing.js";

export type V3 = [number, number, number];
export type V2 = [number, number];
export const directions = ["east", "west", "up", "down", "south", "north"] as const;
export type Face = (typeof directions)[number];
export type UVMap = Partial<Record<Face, { uv: V2; uv_size?: V2; uv_rotation?: number }>>;
export interface Cube {
  origin: V3;
  size: V3;
  pivot?: V3;
  rotation?: V3;
  inflate?: number;
  mirror?: boolean;
  uv?: V2 | UVMap;
}
export interface Bone {
  name: string;
  parent?: string;
  pivot?: V3;
  rotation?: V3;
  cubes?: Cube[];
  mirror?: boolean;
  inflate?: number;
}
export type Geometry = {
  description: { identifier: string; texture_width: number; texture_height: number };
  bones: Bone[];
};
export type Selection = { bone: number; cube?: number };
export type Model = { geo: Geometry; texture: string; version: string; texturePath?: string };
export const zero: V3 = [0, 0, 0];
export function center(cube: Cube) {
  return cube.origin.map((x, i) => x + cube.size[i]! / 2) as V3;
}

export function faceUV(
  cube: Cube,
  face: Face,
): { uv: V2; uv_size: V2; uv_rotation?: number } | undefined {
  const [x, y, z] = cube.size;
  const uv = cube.uv ?? [0, 0];
  const [u, v] = Array.isArray(uv) ? uv : ([0, 0] as V2);
  const box: Record<Face, [number, number, number, number]> = {
    east: [u, v + z, z, y],
    north: [u + z, v + z, x, y],
    west: [u + z + x, v + z, z, y],
    south: [u + 2 * z + x, v + z, x, y],
    up: [u + z, v, x, z],
    down: [u + z + x, v + z, x, -z],
  };
  const [a, b, w, h] = box[face];
  if (Array.isArray(uv)) return { uv: [a, b], uv_size: [w, h] };
  const entry = uv[face];
  return entry && { ...entry, uv_size: entry.uv_size ?? [w, Math.abs(h)] };
}

export function template(id: string, animal: boolean): Geometry {
  const bones: Bone[] = animal
    ? [
        {
          name: "body",
          pivot: [0, 9, 0],
          cubes: [{ origin: [-5, 5, -6], size: [10, 8, 12], uv: [0, 0] }],
        },
        {
          name: "head",
          parent: "body",
          pivot: [0, 11, -5],
          cubes: [{ origin: [-4, 9, -12], size: [8, 8, 8], uv: [0, 21] }],
        },
      ]
    : [
        {
          name: "body",
          pivot: [0, 4, 0],
          cubes: [{ origin: [-4, 0, -4], size: [8, 8, 8], uv: [0, 0] }],
        },
      ];
  if (animal)
    for (const z of [-4, 4])
      for (const x of [-3, 3]) {
        bones.push({
          name: (z < 0 ? "front" : "back") + (x < 0 ? "_left" : "_right"),
          parent: "body",
          pivot: [x, 5, z],
          cubes: [{ origin: [x - 1.5, 0, z - 1.5], size: [3, 5, 3], uv: [34, 21] }],
        });
      }
  return { description: { identifier: id, texture_width: 64, texture_height: 64 }, bones };
}
export function starterTexture() {
  const c = surface(64, 64),
    g = c.getContext("2d")!;
  g.fillStyle = "#70beaa";
  g.fillRect(0, 0, 64, 64);
  g.fillStyle = "#488b83";
  g.fillRect(34, 21, 12, 8);
  g.fillStyle = "#eddfae";
  g.fillRect(8, 34, 8, 3);
  g.fillStyle = "#193641";
  for (const x of [9, 14]) g.fillRect(x, 31, 1, 2);
  g.fillRect(11, 34, 2, 1);
  return c.toDataURL().split(",")[1]!;
}

function vector(v: unknown, n: number) {
  return Array.isArray(v) && v.length === n && v.every(Number.isFinite);
}
function oriented(part: Row) {
  return (
    (part.pivot === undefined || vector(part.pivot, 3)) &&
    (part.rotation === undefined || vector(part.rotation, 3)) &&
    (part.inflate === undefined || Number.isFinite(part.inflate))
  );
}
function textureDimension(value: unknown) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.max(1, Math.round(n)) : 64;
}

export function geometry(value: unknown): Geometry {
  const geo = obj(value),
    desc = obj(geo.description);
  if (!str(desc.identifier) || !rows(geo.bones)) throw new Error("模型缺少标识符或骨骼列表。");
  const names = new Map<string, string>();
  for (const b of geo.bones) {
    const name = str(b.name);
    if (
      !name ||
      names.has(name) ||
      !oriented(b) ||
      (b.parent !== undefined && typeof b.parent !== "string")
    )
      throw new Error("请检查重复的骨骼名称、旋转和轴心。");
    names.set(name, str(b.parent));
    if (b.poly_mesh || b.texture_meshes)
      throw new Error("当前仅支持由骨骼和长方体组成的基岩版模型。");
    const cubes = b.cubes ?? [];
    if (!rows(cubes)) throw new Error("骨骼中的方块列表无效。");
    for (const c of cubes) {
      if (!vector(c.origin, 3) || !vector(c.size, 3) || !oriented(c))
        throw new Error(name + " 的方块坐标、尺寸或旋转无效。");
      if (c.uv === undefined || vector(c.uv, 2)) continue;
      if (
        !isRow(c.uv) ||
        Object.values(c.uv).some(
          (f) =>
            !isRow(f) || !vector(f.uv, 2) || (f.uv_size !== undefined && !vector(f.uv_size, 2)),
        )
      )
        throw new Error(name + " 的 UV 坐标无效。");
    }
  }
  for (const name of names.keys()) {
    const visited = new Set<string>();
    for (let current = name; current; current = names.get(current)!) {
      if (visited.has(current) || !names.has(current))
        throw new Error("骨骼 " + name + " 的父级不存在或形成循环。");
      visited.add(current);
    }
  }
  return {
    ...geo,
    description: {
      ...desc,
      texture_width: textureDimension(desc.texture_width),
      texture_height: textureDimension(desc.texture_height),
    },
  } as unknown as Geometry;
}

function json(content: string) {
  const errors: ParseError[] = [];
  const doc = parse(content.replace(/^\uFEFF/, ""), errors, { allowTrailingComma: true });
  return errors.length ? {} : obj(doc);
}
export function importGeometry(content: string) {
  const doc = json(content);
  const models = doc["minecraft:geometry"];
  if (!rows(models) || !models.length)
    throw new Error("请选择包含 minecraft:geometry 的基岩版 .geo.json 模型。");
  return { models, version: str(doc.format_version) || "1.12.0" };
}

export function modelFiles(snapshot: VfsSnapshot, identifier: string) {
  const clients: { path: string; doc: Row; desc: Row }[] = [];
  const models: { path: string; doc: Row; list: Row[]; index: number; id: string }[] = [];
  for (const [path, file] of Object.entries(snapshot.files)) {
    if (file.kind !== "text" || !/^RP\/(entity|models)\/.+\.json$/i.test(path)) continue;
    const doc = json(file.content);
    const desc = obj(obj(doc["minecraft:client_entity"]).description);
    if (desc.identifier) clients.push({ path, doc, desc });
    const list = doc["minecraft:geometry"];
    if (rows(list))
      list.forEach((g, index) =>
        models.push({ path, doc, list, index, id: str(obj(g.description).identifier) }),
      );
  }
  const client = clients.find((c) => c.desc.identifier === identifier);
  const desc = client?.desc ?? {};
  const id = str(obj(desc.geometry).default);
  const file = models.find((m) => m.id === id);
  const shared =
    !!id &&
    clients.some((c) =>
      Object.entries(obj(c.desc.geometry)).some(
        ([slot, ref]) => ref === id && (c !== client || slot !== "default"),
      ),
    );
  const texture = str(obj(desc.textures).default).replace(/\.png$/i, "");
  const image = snapshot.files["RP/" + texture + ".png"];
  const stem = identifier.toLowerCase().replace(/[^a-z0-9_]/g, "_");
  const base = "geometry." + identifier.replace(":", ".");
  let nextId = base,
    n = 2;
  while (models.some((m) => m.id === nextId)) nextId = base + "_" + n++;
  return {
    snapshot,
    identifier,
    stem,
    client,
    desc,
    file,
    shared,
    models,
    nextId,
    texture,
    png: image?.kind === "binary" ? image.base64 : undefined,
  };
}
export type Files = ReturnType<typeof modelFiles>;

export function saveModel(files: Files, model: Model) {
  const { snapshot, identifier, stem, desc, client, file, nextId, shared } = files;
  const vfs = VirtualFileSystem.fromSnapshot(snapshot);
  function available(dir: string, ext: string) {
    let path = dir + stem + ext,
      i = 2;
    while (vfs.has(path)) path = dir + stem + "_" + i++ + ext;
    return path;
  }
  const update = file && !shared && model.geo.description.identifier === file.id;
  const id = update ? file.id : nextId;
  const geo = { ...model.geo, description: { ...model.geo.description, identifier: id } };
  if (update) {
    const list = [...file.list];
    list[file.index] = geo;
    vfs.writeJson(file.path, { ...file.doc, "minecraft:geometry": list });
  } else {
    vfs.writeJson(available("RP/models/entity/", ".geo.json"), {
      format_version: model.version,
      "minecraft:geometry": [geo],
    });
  }
  let texture = files.texture;
  if (files.png !== model.texture || model.texturePath) {
    const source = model.texturePath && snapshot.files[model.texturePath];
    const existing = source && source.kind === "binary" && source.base64 === model.texture;
    const target = existing ? model.texturePath! : available("RP/textures/entity/", ".png");
    if (!existing) vfs.writeBase64(target, model.texture);
    texture = target.slice(3, -4);
  }
  const controllers = desc.render_controllers;
  const controller = "controller.render." + identifier.replace(":", ".") + ".studio";
  const createController = !Array.isArray(controllers) || !controllers.length;
  if (createController) {
    let key = controller,
      i = 2;
    const entries = Object.entries(snapshot.files).filter(([path]) =>
      path.startsWith("RP/render_controllers/"),
    );
    while (entries.some(([, f]) => f.kind === "text" && f.content.includes('"' + key + '"')))
      key = controller + "_" + i++;
    vfs.writeJson(available("RP/render_controllers/", ".render_controllers.json"), {
      format_version: "1.8.0",
      render_controllers: {
        [key]: {
          geometry: "Geometry.default",
          materials: [{ "*": "Material.default" }],
          textures: ["Texture.default"],
        },
      },
    });
    writeClient(key);
  } else writeClient();
  function writeClient(key?: string) {
    const doc = client?.doc ?? { format_version: "1.10.0" };
    const root = obj(doc["minecraft:client_entity"]);
    vfs.writeJson(client?.path ?? available("RP/entity/", ".entity.json"), {
      ...doc,
      "minecraft:client_entity": {
        ...root,
        description: {
          ...desc,
          identifier,
          materials: { default: "entity_alphatest", ...obj(desc.materials) },
          geometry: { ...obj(desc.geometry), default: id },
          textures: { ...obj(desc.textures), default: texture },
          render_controllers: key ? [key] : controllers,
        },
      },
    });
  }
  return vfs.toSnapshot();
}
