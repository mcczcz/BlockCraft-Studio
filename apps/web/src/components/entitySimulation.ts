import { obj, str, readJson, type Row } from "./blockLoot.js";
import { catalog, decodeClip, sample, type Clip, type Pose } from "./entityAnimation.js";
import type { Files } from "./entityModel.js";
import { parseExpression, type Expression } from "./molangExpression.js";

export type Queries = Record<string, number>;
export function condition(text: string) {
  const tree = parseExpression(text)?.tree;
  return (q: Queries) => {
    function run(node: Expression): number {
      const { op, args } = node;
      if (op === "value") {
        const key = (node.value ?? "").toLowerCase().replace(/^(q|query)\./, "");
        if (key === "true") return 1;
        if (key === "false") return 0;
        return Object.hasOwn(q, key) ? q[key]! : Number(key);
      }
      const [a, b, c] = args.map(run) as [number, number, number];
      if (!Number.isFinite(a) || (args.length > 1 && !Number.isFinite(b))) return NaN;
      switch (op) {
        case "&&": return Number(!!a && !!b);
        case "||": return Number(!!a || !!b);
        case "!": return Number(!a);
        case "neg": return -a;
        case "==": return Number(a === b);
        case "!=": return Number(a !== b);
        case ">": return Number(a > b);
        case ">=": return Number(a >= b);
        case "<": return Number(a < b);
        case "<=": return Number(a <= b);
        case "+": return a + b;
        case "-": return a - b;
        case "*": return a * b;
        case "/": return b ? a / b : NaN;
        case "?:": return a ? b : c;
        case "math.abs": return Math.abs(a);
        case "math.min": return Math.min(a, b);
        case "math.max": return Math.max(a, b);
        case "math.clamp": return Math.max(b, Math.min(c, a));
        default: return NaN;
      }
    }
    return tree ? run(tree) : NaN;
  };
}
export function animationLibrary(files: Files) {
  const clips = new Map<string, Clip>();
  const problems: string[] = [];
  for (const binding of catalog(files).bindings) {
    try {
      const clip = decodeClip(binding.raw, binding.doc.format_version);
      clips.set(binding.alias, clip);
      if (Object.values(clip.tracks).some((track) => Object.values(track).some((frames) =>
        frames.some((f) => f.value.some((v) => typeof v === "string" && !Number.isFinite(Number(v)))))))
        problems.push(binding.alias + " 含表达式关键帧，仅显示可计算的数值部分。");
    } catch { problems.push(binding.alias + " 的动画格式无法预览。"); }
  }
  const controllers = new Map<string, Row>();
  const bindings = obj(files.desc.animations);
  for (const path of Object.keys(files.snapshot.files)) {
    if (!path.startsWith("RP/animation_controllers/")) continue;
    const definitions = obj(readJson(files.snapshot, path)?.animation_controllers);
    for (const [alias, id] of Object.entries(bindings)) {
      if (alias !== "studio_phases" && Object.hasOwn(definitions, str(id)))
        controllers.set(alias, obj(definitions[str(id)]));
    }
  }
  const animate = obj(files.desc.scripts).animate;
  return { clips, controllers, animate, problems };
}
export function weights(animate: unknown, q: Queries, clips: Map<string, Clip>) {
  const result: Record<string, number> = Object.create(null);
  if (!Array.isArray(animate)) return result;
  for (const part of animate) {
    if (typeof part === "string" && clips.has(part)) result[part] = 1;
    for (const [key, value] of Object.entries(obj(part))) {
      if (!clips.has(key)) continue;
      const weight = typeof value === "number" ? value : condition(str(value))(q);
      if (weight > 0) result[key] = Math.min(1, weight);
    }
  }
  return result;
}

export function mix(clips: Map<string, Clip>, active: Queries, time: number) {
  const pose: Pose = Object.create(null);
  for (const [alias, weight] of Object.entries(active)) {
    const clip = clips.get(alias);
    if (!clip || !weight || (clip.loop === false && time > clip.length)) continue;
    const frame = sample(clip, clip.loop === true ? time % clip.length : Math.min(time, clip.length));
    for (const [name, track] of Object.entries(frame)) {
      const result = pose[name] ??= { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] };
      for (const axis of [0, 1, 2] as const) {
        result.rotation[axis] += track.rotation[axis] * weight;
        result.position[axis] += track.position[axis] * weight;
        result.scale[axis] *= 1 + (track.scale[axis] - 1) * weight;
      }
    }
  }
  return pose;
}
