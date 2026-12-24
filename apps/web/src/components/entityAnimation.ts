import { VirtualFileSystem } from "@mc-studio/bedrock";
import { parse, type ParseError } from "jsonc-parser";
import { obj, isRow, str, type Row } from "./blockLoot.js";
import { type Files, type V3, type Bone } from "./entityModel.js";

export const channels = ["rotation", "position", "scale"] as const;
export type Channel = (typeof channels)[number];
export type Axis = number | string;
export type Vector = [Axis, Axis, Axis];
export type Frame = {
  time: number;
  value: Vector;
  pre?: Vector;
  mode?: "linear" | "catmullrom";
  key?: string;
  original?: unknown;
  direct?: boolean;
};
export const eventKeys = ["particle_effects", "sound_effects", "timeline"] as const;
export function eventTimes(clip: Clip) {
  return eventKeys.flatMap((key) =>
    Object.keys(obj(clip.settings?.[key])).map(Number).filter(Number.isFinite),
  );
}
export type Track = Partial<Record<Channel, Frame[]>>;
export type Pose = Record<string, Record<Channel, V3>>;
export type Clip = {
  length: number;
  loop: boolean | "hold_on_last_frame";
  tracks: Record<string, Track>;
  settings?: Row;
  boneSettings?: Record<string, Row>;
  originalLength?: number;
  version?: unknown;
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
  function numeric(v: Vector) {
    return v.map((x, i) => (Number.isFinite(Number(x)) ? Number(x) : defaults[channel][i])) as V3;
  }
  const i = frames.findIndex((f) => f.time >= time);
  if (i < 0) return numeric(frames.at(-1)!.value);
  const b = frames[i]!;
  if (b.time === time) return numeric(b.value);
  const end = numeric(b.pre ?? b.value);
  if (!i) return end;
  const a = frames[i - 1]!,
    start = numeric(a.value);
  const t = (time - a.time) / (b.time - a.time);
  if (a.mode !== "catmullrom" && b.mode !== "catmullrom")
    return start.map((v, j) => v + (end[j]! - v) * t) as V3;
  const prev = numeric(frames[i - 2]?.value ?? a.value);
  const next = numeric(frames[i + 1]?.pre ?? frames[i + 1]?.value ?? b.pre ?? b.value);
  return start.map((p1, j) => {
    const p0 = prev[j]!,
      p2 = end[j]!,
      p3 = next[j]!;
    return (
      p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)))
    );
  }) as V3;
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
  value?: Vector | Frame,
  old = time,
): Clip {
  const tracks = Object.assign(Object.create(null) as Record<string, Track>, clip.tracks);
  const track = { ...tracks[name] };
  const frames = (track[channel] ?? []).filter((f) => f.time !== old && f.time !== time);
  if (value) {
    const previous = track[channel]?.find((f) => f.time === old);
    const next = Array.isArray(value)
      ? { ...previous, value, original: previous?.value === value ? previous.original : undefined }
      : value;
    frames.push({ ...next, time });
  }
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
function asVector(value: unknown): Vector {
  const axis = (v: unknown) => typeof v === "string" || typeof v === "number";
  if (typeof value === "number" || typeof value === "string") return [value, value, value];
  if (Array.isArray(value) && value.length === 3 && value.every(axis)) return value as Vector;
  if (isRow(value) && [value.x, value.y, value.z].every(axis))
    return [value.x, value.y, value.z] as Vector;
  throw new Error("关键帧应为数值、Molang 或三轴向量。");
}
export function decodeClip(raw: Row, version?: unknown): Clip {
  const tracks: Record<string, Track> = Object.create(null);
  const boneSettings: Record<string, Row> = Object.create(null);
  const { bones, ...settings } = raw;
  if (bones !== undefined && !isRow(bones)) throw new Error("无效的骨骼轨道。");
  let end = 0;
  for (const key of eventKeys)
    for (const t of Object.keys(obj(raw[key])))
      if (Number.isFinite(Number(t))) end = Math.max(end, Number(t));
  for (const [name, source] of Object.entries(obj(bones))) {
    if (!isRow(source)) throw new Error("请检查骨骼 " + name + " 的动画配置。");
    const extra = { ...source };
    const track: Track = {};
    for (const channel of channels) {
      const value = source[channel];
      if (value === undefined) continue;
      const direct = !isRow(value) || "pre" in value || "post" in value || "x" in value;
      const entries = direct ? [["0", value] as const] : Object.entries(value);
      if (!entries.length) continue;
      track[channel] = entries
        .map(([key, v]): Frame => {
          const time = Number(key);
          if (!key.trim() || !Number.isFinite(time) || time < 0)
            throw new Error("关键帧时间无效。");
          end = Math.max(end, time);
          const data = obj(v);
          return {
            time,
            key,
            direct,
            original: v,
            value: asVector(data.post ?? data.pre ?? v),
            pre: data.pre !== undefined ? asVector(data.pre) : undefined,
            mode:
              data.lerp_mode === "catmullrom" || data.lerp_mode === "linear"
                ? data.lerp_mode
                : undefined,
          };
        })
        .sort((a, b) => a.time - b.time);
      delete extra[channel];
    }
    if (Object.keys(extra).length || !Object.keys(source).length) boneSettings[name] = extra;
    if (Object.keys(track).length) tracks[name] = track;
  }
  const length =
    Math.max(end, typeof raw.animation_length === "number" ? raw.animation_length : 0) || 1;
  const loop = raw.loop === "hold_on_last_frame" ? raw.loop : raw.loop === true;
  return { tracks, length, loop, settings, boneSettings, originalLength: length, version };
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
  const bones = Object.assign(Object.create(null) as Row, clip.boneSettings ?? {});
  function encodeFrame(f: Frame, direct = false) {
    // Scalar shorthand is valid on a channel. Timed samples use vectors.
    if (
      f.original !== undefined &&
      (direct || !f.direct || isRow(f.original) || Array.isArray(f.original))
    )
      return f.original;
    if (!f.mode && !f.pre) return f.value;
    return { ...(f.mode && { lerp_mode: f.mode }), ...(f.pre && { pre: f.pre }), post: f.value };
  }
  for (const [name, track] of Object.entries(clip.tracks)) {
    const bone = { ...obj(bones[name]) };
    for (const [channel, frames] of Object.entries(track)) {
      const first = frames[0]!;
      bone[channel] =
        frames.length === 1 && first.direct && first.time === 0 && !first.mode && !first.pre
          ? encodeFrame(first, true)
          : Object.fromEntries(
              frames.map((f) => [
                f.key !== undefined && Number(f.key) === f.time ? f.key : String(f.time),
                encodeFrame(f),
              ]),
            );
    }
    bones[name] = bone;
  }
  const next: Row = { ...(clip.settings ?? raw) };
  if (clip.originalLength !== clip.length) next.animation_length = clip.length;
  if (
    !clip.settings ||
    clip.loop !== (next.loop === "hold_on_last_frame" ? next.loop : next.loop === true)
  )
    next.loop = clip.loop;
  if (Object.keys(bones).length || raw.bones !== undefined || !clip.settings) next.bones = bones;
  return next;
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
    ? { format_version: binding?.doc.format_version ?? clip.version ?? "1.8.0" }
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
