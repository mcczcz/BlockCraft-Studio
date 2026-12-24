import { VirtualFileSystem, type VfsSnapshot } from "@mc-studio/bedrock";
import { useRef, useState } from "react";
import { useProjectStore } from "../store/projectStore.js";
import { useUnsavedDraft } from "../store/draftGuard.js";
import { type Row, blockInfo, obj, str, withComponents, readJson, isRow } from "./blockLoot.js";
import { Panel } from "./Panel.js";
import { PixelEditor, type PixelSession } from "./PixelEditor.js";
import { composite, surface } from "./pixelDrawing.js";

const names = { up: "上", down: "下", north: "北", south: "南", west: "西", east: "东" };
type Side = keyof typeof names;
type Target = Side | "*";
const sides = Object.keys(names) as Side[];
const turns = {
  up: "X(90deg)",
  down: "X(-90deg)",
  south: "Y(0deg)",
  north: "Y(180deg)",
  east: "Y(90deg)",
  west: "Y(-90deg)",
};
const atlasPath = "RP/textures/terrain_texture.json";
type Images = Partial<Record<Target, string>>;

function material(faces: Row, side: Target) {
  const entry = faces[side] ?? faces["*"];
  return obj(typeof entry === "string" ? faces[entry] : entry);
}

export function blockImages(
  snapshot: VfsSnapshot,
  faces: Row,
  data: Row,
  vanilla?: Record<string, string>,
) {
  const images: Images = {};
  for (const side of ["*" as const, ...sides]) {
    if (!(side in faces)) continue;
    const key = str(material(faces, side).texture);
    const value = obj(data[key]).textures;
    const location = Array.isArray(value) ? value[0] : value;
    const relative = (str(location) || str(obj(location).path)).replace(/\.png$/i, "");
    const file = snapshot.files["RP/" + relative + ".png"];
    images[side] =
      file?.kind === "binary"
        ? file.base64
        : vanilla?.[relative ? relative.replace(/^textures\//, "") : "blocks/" + key];
  }
  return images;
}

type Angle = { x: number; y: number };
export function BlockCube({
  images,
  active,
  select,
  angle,
  live,
}: {
  images: Images;
  active?: Target;
  select: (side: Side) => void;
  angle: { current: Angle };
  live?: { current: Partial<Record<Side, HTMLCanvasElement | null>> };
}) {
  const [rotation, setRotation] = useState(angle.current);
  const wasDrag = useRef(false);
  const drag = useRef<{ x: number; y: number; start: Angle; moved: boolean } | null>(null);
  return (
    <div
      className="relative grid h-44 touch-none select-none place-items-center overflow-hidden rounded-xl bg-zinc-950/70 cursor-grab active:cursor-grabbing"
      style={{ perspective: 620 }}
      onPointerDown={(e) => {
        if (!e.isPrimary || e.button !== 0) return;
        wasDrag.current = false;
        (e.target as Element).setPointerCapture(e.pointerId);
        drag.current = { x: e.clientX, y: e.clientY, start: rotation, moved: false };
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d || !e.isPrimary) return;
        const dx = e.clientX - d.x,
          dy = e.clientY - d.y;
        if (!d.moved && Math.hypot(dx, dy) < 4) return;
        d.moved = true;
        angle.current = {
          x: Math.max(-89, Math.min(89, d.start.x - dy * 0.85)),
          y: d.start.y + dx * 0.85,
        };
        setRotation(angle.current);
      }}
      onPointerCancel={() => {
        drag.current = null;
      }}
      onPointerUp={() => {
        wasDrag.current = drag.current?.moved ?? false;
        drag.current = null;
      }}
    >
      <div
        className="relative size-[90px]"
        style={{
          transformStyle: "preserve-3d",
          transform: "rotateX(" + rotation.x + "deg) rotateY(" + rotation.y + "deg)",
        }}
      >
        {sides.map((side) => {
          const image = side in images ? images[side] : images["*"];
          const editing = active === side || (active === "*" && !(side in images));
          return (
            <button
              key={side}
              type="button"
              aria-label={"绘制" + names[side] + "面"}
              title={names[side] + "面"}
              onClick={(e) => {
                if (e.detail === 0 || !wasDrag.current) select(side);
              }}
              className="alpha-board absolute inset-0 grid size-full grid-cols-1 grid-rows-1 cursor-pointer place-items-center overflow-hidden text-xs"
              style={{
                transform: "rotate" + turns[side] + " translateZ(45px)",
                backfaceVisibility: "hidden",
              }}
            >
              {editing ? (
                <canvas
                  ref={(node) => {
                    if (live) live.current[side] = node;
                  }}
                  className="pointer-events-none size-full [image-rendering:pixelated]"
                />
              ) : image ? (
                <img
                  alt=""
                  className="pointer-events-none size-full [image-rendering:pixelated]"
                  src={"data:image/png;base64," + image}
                />
              ) : (
                names[side]
              )}
              <span
                className={
                  "pointer-events-none absolute inset-0 border-2 " +
                  (editing ? "border-emerald-400" : "border-black/15")
                }
                style={{
                  background:
                    "rgba(0,0,0," +
                    { up: 0, down: 0.38, north: 0.15, south: 0.09, west: 0.24, east: 0.27 }[side] +
                    ")",
                }}
              />
            </button>
          );
        })}
      </div>
    </div>
  );
}

function png(session: PixelSession) {
  const { width, height } = session.drawing.layers[0]!.image;
  const canvas = surface(width, height);
  composite(canvas, session.drawing);
  return canvas.toDataURL().split(",")[1]!;
}

function usesTexture(value: unknown, path: string): boolean {
  if (Array.isArray(value)) return value.some((entry) => usesTexture(entry, path));
  if (isRow(value)) return Object.values(value).some((entry) => usesTexture(entry, path));
  return value === path || value === path + ".png";
}

function saveFaces(path: string, doc: Row, changes: Images, reset: Set<Side>) {
  const { snapshot, namespace, applySnapshot } = useProjectStore.getState();
  const vfs = VirtualFileSystem.fromSnapshot(snapshot);
  const atlas = readJson(snapshot, atlasPath);
  if (vfs.has(atlasPath) && !isRow(atlas?.texture_data))
    throw new Error("请先修复 terrain_texture.json 的 texture_data。");
  const data = { ...obj(atlas?.texture_data) };
  const { components, identifier } = blockInfo(doc);
  const original = obj(components["minecraft:material_instances"]);
  const faces = { ...original };
  for (const side of reset) delete faces[side];
  for (const [key, image] of Object.entries(changes)) {
    const side = key as Target;
    const base =
      identifier.replace(/[^a-z0-9_]/gi, "_").toLowerCase() + (side === "*" ? "" : "_" + side);
    let name = base,
      index = 2;
    const relative = (id: string) => "textures/blocks/" + id;
    const file = (id: string) => "RP/" + relative(id) + ".png";
    // Only update an editor-owned file in place if the binding is private to this face.
    const current = str(obj(original[side]).texture);
    const own =
      (current === base ||
        (current.startsWith(base + "_") && /^\d+$/.test(current.slice(base.length + 1)))) &&
      obj(data[current]).textures === relative(current) &&
      Object.entries(original).every(
        ([k, v]) => k === side || (obj(v).texture !== current && v !== side),
      ) &&
      Object.entries(data).every(([k, v]) => k === current || !usesTexture(v, relative(current))) &&
      !Object.entries(snapshot.files).some(
        ([p, entry]) =>
          p !== atlasPath &&
          p !== path &&
          entry.kind === "text" &&
          (entry.content.includes('"' + current + '"') ||
            entry.content.includes('"' + relative(current) + '"') ||
            entry.content.includes('"' + relative(current) + '.png"')),
      );
    if (own) name = current;
    else while (name in data || vfs.has(file(name))) name = base + "_" + index++;
    vfs.writeBase64(file(name), image!);
    if (!own) data[name] = { textures: relative(name) };
    faces[side] = { render_method: "opaque", ...material(original, side), texture: name };
  }
  if (!faces["*"]) faces["*"] = { texture: "stone", render_method: "opaque" };
  if (Object.keys(changes).length)
    vfs.writeJson(atlasPath, {
      resource_pack_name: namespace,
      texture_name: "atlas.terrain",
      padding: 8,
      num_mip_levels: 4,
      ...atlas,
      texture_data: data,
    });
  vfs.writeJson(
    path,
    withComponents(doc, {
      ...(!components["minecraft:geometry"] && {
        "minecraft:geometry": "minecraft:geometry.full_block",
      }),
      "minecraft:material_instances": faces,
    }),
  );
  applySnapshot(vfs.toSnapshot());
}

export function BlockPainter({
  path,
  doc,
  initial,
  images,
  close,
}: {
  path: string;
  doc: Row;
  initial: Target;
  images: Images;
  close: () => void;
}) {
  const [target, setTarget] = useState(initial);
  const [baseImages] = useState(images);
  const [reset, setReset] = useState(new Set<Side>());
  const [changed, setChanged] = useState(new Set<Target>());
  const [cache, setCache] = useState<Images>({});
  const angle = useRef({ x: -26, y: -34 });
  const sessions = useRef(new Map<Target, PixelSession>());
  const live = useRef<Partial<Record<Side, HTMLCanvasElement | null>>>({});
  const sources = { ...baseImages };
  for (const side of reset) delete sources[side];
  Object.assign(sources, cache);
  const dirty = changed.size > 0 || reset.size > 0;
  useUnsavedDraft(dirty);
  function switchTo(next: Target) {
    if (next === target) return;
    const session = sessions.current.get(target);
    const copy = { ...cache };
    if (changed.has(target) && session) copy[target] = png(session);
    else {
      delete copy[target];
      sessions.current.delete(target);
    }
    setCache(copy);
    setTarget(next);
  }
  function cancel() {
    if (!dirty || window.confirm("放弃所有面尚未保存的绘制内容？")) close();
  }
  function inherit(side: Side) {
    if (changed.has(side) && !window.confirm("放弃这个面的单独绘制，改用默认贴图？")) return;
    sessions.current.delete(side);
    const copy = { ...cache };
    delete copy[side];
    setCache(copy);
    if (side in baseImages) setReset(new Set(reset).add(side));
    const next = new Set(changed);
    next.delete(side);
    setChanged(next);
    setTarget("*");
  }
  return (
    <Panel
      title={"绘制方块贴图 · " + (target === "*" ? "默认面" : names[target] + "面")}
      layout="editor"
      onClose={cancel}
    >
      <PixelEditor
        key={target}
        source={target in sources ? sources[target] : sources["*"]}
        onClose={cancel}
        onSaved={close}
        embedded={{
          session: sessions.current.get(target),
          remember(session) {
            sessions.current.set(target, session);
            const edited = session.drawing.layers !== session.original;
            if (edited !== changed.has(target)) {
              const next = new Set(changed);
              if (edited) next.add(target);
              else next.delete(target);
              setChanged(next);
            }
          },
          preview(canvas) {
            for (const side of sides) {
              const dst = live.current[side];
              if (!dst) continue;
              dst.width = canvas.width;
              dst.height = canvas.height;
              dst.getContext("2d")!.drawImage(canvas, 0, 0);
            }
          },
          canSave: dirty,
          label: "保存方块贴图",
          save() {
            const changes: Images = {};
            for (const side of changed) changes[side] = png(sessions.current.get(side)!);
            saveFaces(path, doc, changes, reset);
            close();
          },
          sidebar: (
            <div className="space-y-2">
              <BlockCube
                images={sources}
                active={target}
                select={switchTo}
                angle={angle}
                live={live}
              />
              <p className="text-xs text-zinc-400">
                拖动旋转，点一个面单独画。切换面会保留草稿，最后一起保存。
              </p>
              <div className="grid grid-cols-3 gap-1">
                {["*" as const, ...sides].map((side) => (
                  <button
                    key={side}
                    type="button"
                    aria-pressed={target === side}
                    className={"action ghost-outline " + (side === "*" ? "col-span-3" : "")}
                    onClick={() => switchTo(side)}
                  >
                    {side === "*" ? "默认 · 所有未单独绘制的面" : names[side] + "面"}
                    {changed.has(side) ? " •" : side !== "*" && side in sources ? " ◇" : ""}
                  </button>
                ))}
              </div>
              {target !== "*" && (target in sources || changed.has(target)) && (
                <button
                  type="button"
                  className="action w-full text-xs"
                  onClick={() => inherit(target)}
                >
                  此面恢复跟随默认贴图
                </button>
              )}
            </div>
          ),
        }}
      />
    </Panel>
  );
}
