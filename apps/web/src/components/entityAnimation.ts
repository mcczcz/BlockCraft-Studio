import { VirtualFileSystem } from "@mc-studio/bedrock";
import { parse, type ParseError } from "jsonc-parser";
import { obj, isRow, str, type Row } from "./blockLoot.js";
import { type Files, type V3, type Bone } from "./entityModel.js";

export const channels = ["rotation", "position", "scale"] as const;
export type Channel = (typeof channels)[number];
export type Frame = { time: number; value: V3 };
export type Track = Partial<Record<Channel, Frame[]>>;
export type Pose = Record<string, Record<Channel, V3>>;
export type Clip = {
  length: number;
  loop: boolean | "hold_on_last_frame";
  tracks: Record<string, Track>;
};
export const defaults: Record<Channel, V3> = {
  rotation: [0, 0, 0],
  position: [0, 0, 0],
  scale: [1, 1, 1],
};
export const playback = {
  always: "始终播放",
  moving: "移动时播放",
  idle: "静止时播放",
  manual: "仅注册，交给控制器调用",
  preserve: "保留现有播放条件",
};
export type Trigger = keyof typeof playback;
export type Binding = {
  alias: string;
  id: string;
  path: string;
  doc: Row;
  raw: Row;
  shared: boolean;
};
export type Draft = { clip: Clip; alias: string; trigger: Trigger; binding?: Binding };

export function evaluate(frames: Frame[] | undefined, channel: Channel, time: number): V3 {
  if (!frames?.length) return defaults[channel];
  const i = frames.findIndex((f) => f.time >= time);
  if (i < 0) return frames[frames.length - 1]!.value;
  const b = frames[i]!;
  if (!i || b.time === time) return b.value;
  const a = frames[i - 1]!;
  const t = (time - a.time) / (b.time - a.time);
  return a.value.map((v, axis) => v + (b.value[axis]! - v) * t) as V3;
}
export function sample(clip: Clip, time: number): Pose {
  return Object.assign(
    Object.create(null) as Pose,
    Object.fromEntries(
      Object.entries(clip.tracks).map(([name, track]) => [
        name,
        {
          rotation: evaluate(track.rotation, "rotation", time),
          position: evaluate(track.position, "position", time),
          scale: evaluate(track.scale, "scale", time),
        },
      ]),
    ),
  );
}
export function editFrame(
  clip: Clip,
  name: string,
  channel: Channel,
  time: number,
  value?: V3,
  old = time,
): Clip {
  const tracks = Object.assign(Object.create(null) as Record<string, Track>, clip.tracks);
  const track = { ...tracks[name] };
  const frames = (track[channel] ?? []).filter((f) => f.time !== old && f.time !== time);
  if (value) frames.push({ time, value });
  if (frames.length) track[channel] = frames.sort((a, b) => a.time - b.time);
  else delete track[channel];
  if (Object.keys(track).length) tracks[name] = track;
  else delete tracks[name];
  return { ...clip, tracks };
}

export function templateClip(
  kind: "empty" | "nod" | "walk" | "float",
  bones: Bone[],
  selected: string,
): Clip {
  const clip: Clip = { length: kind === "float" ? 2 : 1, loop: true, tracks: Object.create(null) };
  if (kind === "empty") return clip;
  const root = bones.find((b) => !b.parent)?.name ?? selected;
  function swing(name: string, angle: number) {
    clip.tracks[name] = {
      rotation: [0, 0.25, 0.5, 0.75, 1].map((time, i) => ({
        time,
        value: [([0, 1, 0, -1, 0][i] ?? 0) * angle, 0, 0],
      })),
    };
  }
  if (kind === "walk") {
    for (const b of bones) {
      if (!/^(front|back)_(left|right)$/.test(b.name)) continue;
      swing(b.name, ["front_left", "back_right"].includes(b.name) ? 28 : -28);
    }
  } else if (kind === "nod") swing(bones.find((b) => b.name === "head")?.name ?? selected, 14);
  else
    clip.tracks[root] = {
      position: [
        { time: 0, value: [0, 0, 0] },
        { time: 1, value: [0, 1.5, 0] },
        { time: 2, value: [0, 0, 0] },
      ],
    };
  return clip;
}
function asVector(value: unknown): V3 {
  if (typeof value === "number" && Number.isFinite(value)) return [value, value, value];
  if (Array.isArray(value) && value.length === 3 && value.every(Number.isFinite))
    return value as V3;
  throw new Error("此动画含表达式或特殊插值，请在文件中编辑。");
}
export function decodeClip(raw: Row): Clip {
  if (
    !isRow(raw.bones) ||
    raw.anim_time_update !== undefined ||
    raw.blend_weight !== undefined ||
    raw.override_previous_animation ||
    (raw.loop !== undefined && typeof raw.loop !== "boolean" && raw.loop !== "hold_on_last_frame")
  )
    throw new Error("此动画包含自定义播放逻辑或缺少骨骼，请在文件中编辑。");
  const tracks: Record<string, Track> = Object.create(null);
  let end = 0;
  for (const [name, source] of Object.entries(raw.bones)) {
    if (!isRow(source) || Object.keys(source).some((k) => !channels.includes(k as Channel)))
      throw new Error("此动画含特殊骨骼设置，请在文件中编辑。");
    const track: Track = {};
    for (const channel of channels) {
      const value = source[channel];
      if (value === undefined) continue;
      const frames = isRow(value)
        ? Object.entries(value)
            .map(([key, v]) => {
              const time = Number(key);
              if (!key.trim() || !Number.isFinite(time) || time < 0)
                throw new Error("关键帧时间无效。");
              end = Math.max(end, time);
              return { time, value: asVector(v) };
            })
            .sort((a, b) => a.time - b.time)
        : [{ time: 0, value: asVector(value) }];
      if (!frames.length || frames.some((f, i) => f.time === frames[i - 1]?.time))
        throw new Error("轨道为空或存在重复时间。");
      track[channel] = frames;
    }
    if (Object.keys(track).length) tracks[name] = track;
  }
  const length = raw.animation_length ?? (end || 1);
  if (typeof length !== "number" || !Number.isFinite(length) || length <= 0 || length < end)
    throw new Error("动画时长无效或短于最后一帧。");
  return { tracks, length, loop: raw.loop ?? false };
}
export function readAnimations(content: string) {
  const errors: ParseError[] = [];
  const doc = obj(parse(content.replace(/^\uFEFF/, ""), errors, { allowTrailingComma: true }));
  if (errors.length || !isRow(doc.animations))
    throw new Error("请选择包含 animations 的基岩版动画 JSON 文件。");
  return { doc, entries: doc.animations };
}
export function catalog(files: Files) {
  const definitions = new Map<string, { path: string; doc: Row; raw: Row }>();
  const duplicate = new Set<string>();
  const refs = new Map<string, number>();
  for (const [path, file] of Object.entries(files.snapshot.files)) {
    if (file.kind !== "text" || !path.endsWith(".json")) continue;
    if (path.startsWith("RP/entity/")) {
      const desc = obj(obj(obj(parse(file.content))["minecraft:client_entity"]).description);
      for (const id of Object.values(obj(desc.animations)))
        if (typeof id === "string") refs.set(id, (refs.get(id) ?? 0) + 1);
    }
    if (!path.startsWith("RP/animations/")) continue;
    try {
      const { doc, entries } = readAnimations(file.content);
      for (const [id, raw] of Object.entries(entries)) {
        if (definitions.has(id)) duplicate.add(id);
        definitions.set(id, { path, doc, raw: obj(raw) });
      }
    } catch {
      /* Invalid JSON stays available in the file editor. */
    }
  }
  const bindings: Binding[] = [];
  for (const [alias, id] of Object.entries(obj(files.desc.animations))) {
    const definition = definitions.get(str(id));
    if (!definition || !str(id).startsWith("animation.")) continue;
    bindings.push({
      alias,
      id: str(id),
      ...definition,
      shared: (refs.get(str(id)) ?? 0) > 1 || duplicate.has(str(id)),
    });
  }
  return { definitions, bindings };
}
export function freeAlias(files: Files, stem: string) {
  const taken = obj(files.desc.animations);
  let name = stem,
    n = 2;
  while (name in taken) name = stem + "_" + n++;
  return name;
}
export function encodeClip(clip: Clip, raw: Row = {}): Row {
  const bones = Object.fromEntries(
    Object.entries(clip.tracks).map(([name, track]) => [
      name,
      Object.fromEntries(
        Object.entries(track).map(([channel, frames]) => [
          channel,
          Object.fromEntries(frames.map((f) => [String(f.time), f.value])),
        ]),
      ),
    ]),
  );
  return { ...raw, animation_length: clip.length, loop: clip.loop, bones };
}
export function saveAnimation(files: Files, draft: Draft, library: ReturnType<typeof catalog>) {
  const { client, desc } = files;
  if (!client) throw new Error("请先保存并绑定实体模型。");
  const { alias, binding, clip, trigger } = draft;
  if (!binding && !/^[a-z][a-z0-9_]*$/.test(alias))
    throw new Error("动作名用小写字母开头，可包含数字和下划线。");
  if (desc.animations !== undefined && !isRow(desc.animations))
    throw new Error("请先检查客户端实体的 animations 配置。");
  if (!binding && alias in obj(desc.animations)) throw new Error("动作名已使用，请换一个名称。");
  const vfs = VirtualFileSystem.fromSnapshot(files.snapshot);
  const fresh = !binding || binding.shared;
  const base = "animation." + files.identifier.replace(":", ".") + "." + alias;
  let id = binding?.id ?? base;
  let path = binding?.path ?? "";
  if (fresh) {
    id = base;
    let i = 2;
    while (library.definitions.has(id) || Object.values(obj(desc.animations)).includes(id))
      id = base + "_" + i++;
    const stem = "RP/animations/" + files.stem + "_" + alias.replace(/[^a-z0-9_]/gi, "_");
    path = stem + ".animation.json";
    i = 2;
    while (vfs.has(path)) path = stem + "_" + i++ + ".animation.json";
  }
  const doc: Row = fresh
    ? { format_version: binding?.doc.format_version ?? "1.8.0" }
    : binding!.doc;
  vfs.writeJson(path, {
    ...doc,
    animations: { ...obj(doc.animations), [id]: encodeClip(clip, binding?.raw) },
  });
  if (!fresh && trigger === "preserve") return vfs.toSnapshot();
  const next: Row = { ...desc, animations: { ...obj(desc.animations), [alias]: id } };
  if (trigger !== "preserve") {
    const scripts = obj(desc.scripts);
    const previous = scripts.animate ?? [];
    if ((desc.scripts !== undefined && !isRow(desc.scripts)) || !Array.isArray(previous))
      throw new Error("请先检查客户端实体的 scripts.animate 配置。");
    const animate: unknown[] = [];
    for (const entry of previous) {
      if (entry === alias) continue;
      if (isRow(entry) && Object.hasOwn(entry, alias)) {
        const rest = { ...entry };
        delete rest[alias];
        if (Object.keys(rest).length) animate.push(rest);
      } else animate.push(entry);
    }
    if (trigger === "always") animate.push(alias);
    if (trigger === "idle" || trigger === "moving")
      animate.push({
        [alias]:
          trigger === "moving"
            ? "query.modified_move_speed > 0.01"
            : "query.modified_move_speed <= 0.01",
      });
    if (animate.length || scripts.animate !== undefined) next.scripts = { ...scripts, animate };
  }
  vfs.writeJson(client.path, {
    ...client.doc,
    "minecraft:client_entity": { ...obj(client.doc["minecraft:client_entity"]), description: next },
  });
  return vfs.toSnapshot();
}
