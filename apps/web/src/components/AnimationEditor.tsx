import { useEffect, useMemo, useRef, useState } from "react";
import {
  Bone,
  Copy,
  Diamond,
  Pause,
  Play,
  Redo2,
  SkipBack,
  Trash2,
  Undo2,
  Upload,
} from "lucide-react";
import { useProjectStore } from "../store/projectStore.js";
import { useUnsavedDraft } from "../store/draftGuard.js";
import { Panel } from "./Panel.js";
import { IconButton } from "./PixelLayers.js";
import { FrameOptions, AnimationDetails } from "./AnimationDetails.js";
import { ModelViewport } from "./ModelViewport.js";
import { type Files, type Model, type V3, geometry, starterTexture } from "./entityModel.js";
import {
  type Channel,
  type Clip,
  type Draft,
  type Trigger,
  catalog,
  channels,
  decodeClip,
  defaults,
  editFrame,
  eventTimes,
  type Frame,
  freeAlias,
  playback,
  readAnimations,
  sample,
  saveAnimation,
  templateClip,
} from "./entityAnimation.js";
import { obj, str } from "./blockLoot.js";

type Props = { files: Files; close: () => void; labels: Record<string, string> };
const titles = { rotation: "旋转", position: "位移", scale: "缩放" };
const kinds = { empty: "空白动作", nod: "点头", walk: "四足行走", float: "上下浮动" };
type Kind = keyof typeof kinds;
const round = (n: number) => Math.round(n * 1000) / 1000;
const framesOf = (clip: Clip) =>
  Object.values(clip.tracks).flatMap((track) => channels.flatMap((c) => track[c] ?? []));

export default function AnimationEditor(props: Props) {
  const [result] = useState(() => {
    const { file, png } = props.files;
    try {
      if (!file) throw new Error("请先绑定实体模型。");
      const geo = geometry(file.list[file.index]);
      if (!geo.bones.length) throw new Error("请先在模型编辑器中添加骨骼。");
      return {
        model: { geo, texture: png ?? starterTexture(), version: str(file.doc.format_version) },
      };
    } catch (error) {
      return { error: String(error) };
    }
  });
  if (!result.model)
    return (
      <Panel layout="picker" title="骨骼动画" onClose={props.close}>
        <p className="p-4 text-sm text-amber-300">{result.error}</p>
      </Panel>
    );
  return <Studio {...props} model={result.model} />;
}
function Studio({ files, labels, close, model }: Props & { model: Model }) {
  const { bones } = model.geo;
  const library = useMemo(() => catalog(files), [files]);
  const [initial] = useState<Draft>(() => ({
    clip: templateClip("empty", bones, bones[0]!.name),
    alias: freeAlias(files, "action"),
    trigger: "always",
  }));
  const [draft, setDraft] = useState(initial);
  const [clean, setClean] = useState(initial);
  const [past, setPast] = useState<Draft[]>([]);
  const [future, setFuture] = useState<Draft[]>([]);
  const [index, setIndex] = useState(0);
  const [channel, setChannel] = useState<Channel>("rotation");
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [copied, setCopied] = useState<{ channel: Channel; frame: Frame }>();
  const [error, setError] = useState("");
  const [imported, setImported] = useState<ReturnType<typeof readAnimations>>();
  const [lengthInput, setLengthInput] = useState<string>();
  const [moveInput, setMoveInput] = useState<string>();
  const merge = useRef("");
  const { clip, alias, binding, trigger } = draft;
  const { length, loop, tracks } = clip;
  const name = bones[index]!.name;
  const selection = useMemo(() => ({ bone: index }), [index]);
  const pose = useMemo(() => sample(clip, time), [clip, time]);
  const value = pose[name]?.[channel] ?? defaults[channel];
  const frames = tracks[name]?.[channel] ?? [];
  const selected = frames.find((f) => f.time === time);
  const all = useMemo(() => framesOf(clip), [clip]);
  const events = useMemo(() => eventTimes(clip), [clip]);
  const last = all.reduce((end, f) => Math.max(end, f.time), Math.max(0, ...events));
  const unknown = Object.keys(tracks).filter((key) => !bones.some((b) => b.name === key));
  const dirty = draft !== clean;
  useUnsavedDraft(dirty);
  const walk = bones.some((b) => /^(front|back)_(left|right)$/.test(b.name));
  const valid = (all.length > 0 || events.length > 0) && !!alias;
  function frameError() {
    if (
      all.some((f) =>
        [...f.value, ...(f.pre ?? [])].some((x) => typeof x === "string" && !x.trim()),
      )
    )
      return "请填全关键帧的三轴数值或 Molang 表达式。";
    for (const key of ["particle_effects", "sound_effects"]) {
      for (const [t, value] of Object.entries(obj(clip.settings?.[key]))) {
        if (
          (Array.isArray(value) ? value : [value]).some((event) => !str(obj(event).effect).trim())
        )
          return t + " 秒的" + (key === "particle_effects" ? "粒子" : "音效") + "缺少效果别名。";
      }
    }
  }
  function seek(t: number) {
    setPlaying(false);
    setTime(Math.max(0, Math.min(length, t)));
    setMoveInput(undefined);
    merge.current = "";
  }
  function change(next: Draft, key = "") {
    if (!key || key !== merge.current) setPast((list) => [...list.slice(-49), draft]);
    merge.current = key;
    setFuture([]);
    setDraft(next);
    setPlaying(false);
    setError("");
  }
  function travel(redo: boolean) {
    const step = (redo ? future : past).at(-1);
    if (!step) return;
    setPast(redo ? [...past, draft] : past.slice(0, -1));
    setFuture(redo ? future.slice(0, -1) : [...future, draft]);
    setDraft(step);
    seek(Math.min(time, step.clip.length));
    setError("");
    setLengthInput(undefined);
  }
  function choose(next: Draft, isSaved = false) {
    if (dirty && !window.confirm("放弃当前动作尚未保存的修改？")) return;
    const bone = bones.findIndex((b) => next.clip.tracks[b.name]);
    const target = bone < 0 ? index : bone;
    setIndex(target);
    setChannel(channels.find((c) => next.clip.tracks[bones[target]!.name]?.[c]) ?? "rotation");
    setPast([]);
    setFuture([]);
    setDraft(next);
    setClean(isSaved ? next : initial);
    setError("");
    setImported(undefined);
    setLengthInput(undefined);
    seek(0);
  }
  function open(source: string) {
    try {
      if (source.startsWith("saved:")) {
        const item = library.bindings[Number(source.slice(6))]!;
        choose(
          { alias: item.alias, clip: decodeClip(item.raw), trigger: "preserve", binding: item },
          true,
        );
      } else if (source.startsWith("file:") || source.startsWith("import:")) {
        const id = source.slice(source.indexOf(":") + 1);
        const raw = source.startsWith("import:")
          ? imported?.entries[id]
          : library.definitions.get(id)?.raw;
        const stem = id
          .split(".")
          .at(-1)!
          .toLowerCase()
          .replace(/[^a-z0-9_]/g, "_");
        choose({
          clip: decodeClip(
            obj(raw),
            source.startsWith("import:")
              ? imported?.doc.format_version
              : library.definitions.get(id)?.doc.format_version,
          ),
          alias: freeAlias(files, /^[a-z]/.test(stem) ? stem : "action"),
          trigger: "always",
        });
      } else {
        const kind = source as Kind;
        choose(
          {
            clip: templateClip(kind, bones, name),
            alias: freeAlias(files, kind === "empty" ? "action" : kind),
            trigger: kind === "walk" ? "moving" : "always",
          },
          kind === "empty",
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }
  function record(c: Channel, v: V3, key = "") {
    setChannel(c);
    let next = clip;
    if (!tracks[name]?.[c] && time > 0) next = editFrame(next, name, c, 0, defaults[c]);
    const frame = tracks[name]?.[c]?.find((f) => f.time === time);
    if (frame?.value.some((x) => typeof x === "string")) {
      setError("此帧含 Molang，请在右侧编辑各轴。");
      return;
    }
    change({ ...draft, clip: editFrame(next, name, c, time, v) }, key);
  }
  function moveKey(next: number) {
    if (!selected || next === time) return;
    if (
      !Number.isFinite(next) ||
      next < 0 ||
      next > length ||
      frames.some((f) => f.time === next)
    ) {
      setError("请选择时长内未被当前轨道占用的时间。");
      return;
    }
    change({ ...draft, clip: editFrame(clip, name, channel, next, selected.value, time) });
    seek(next);
  }
  function play() {
    if (playing) {
      seek(round(time));
      return;
    }
    if (time >= length) setTime(0);
    setPlaying(true);
    setMoveInput(undefined);
    merge.current = "";
  }
  const cursor = useRef(time);
  cursor.current = time;
  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    const origin = performance.now(),
      start = cursor.current;
    function tick(now: number) {
      const t = start + (Math.max(0, now - origin) / 1000) * speed;
      if (t >= length && loop !== true) {
        setTime(length);
        setPlaying(false);
        return;
      }
      setTime(t % length);
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, length, loop, speed]);
  function cancel() {
    if (!dirty || window.confirm("放弃尚未保存的动画修改？")) close();
  }
  function save() {
    const issue = frameError();
    if (issue) {
      setError(issue);
      return;
    }
    try {
      const state = useProjectStore.getState();
      if (state.snapshot !== files.snapshot) throw new Error("项目已更改，请重新打开动画编辑器。");
      state.applySnapshot(saveAnimation(files, draft, library));
      close();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }
  function pick(i: number) {
    setIndex(i);
    seek(round(time));
    setError("");
  }
  const title = labels[name] ?? name;
  return (
    <Panel layout="editor" title={"骨骼动画 · " + files.identifier} onClose={cancel}>
      <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-ink/10 p-2">
        <select
          className="control max-w-52"
          aria-label="新建或打开动作"
          value=""
          onChange={(e) => open(e.target.value)}
        >
          <option disabled value="">
            新建或打开动作
          </option>
          <optgroup label="新建动作">
            {Object.entries(kinds).map(([key, label]) => (
              <option key={key} value={key} disabled={key === "walk" && !walk}>
                {label}
                {key === "walk" && !walk ? "（需四足模板骨骼）" : ""}
              </option>
            ))}
          </optgroup>
          {!!library.bindings.length && (
            <optgroup label="此实体已绑定">
              {library.bindings.map((b, i) => (
                <option key={b.alias} value={"saved:" + i}>
                  {b.alias}
                </option>
              ))}
            </optgroup>
          )}
          {!!library.definitions.size && (
            <optgroup label="从项目复制">
              {Array.from(library.definitions.keys(), (id) => (
                <option key={id} value={"file:" + id}>
                  {id}
                </option>
              ))}
            </optgroup>
          )}
        </select>
        <label className="action ghost-outline relative overflow-hidden">
          <Upload size={15} />
          导入动画
          <input
            type="file"
            accept=".json,.animation.json"
            className="absolute inset-0 w-full cursor-pointer opacity-0"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (!f) return;
              try {
                const input = readAnimations(await f.text());
                if (!Object.keys(input.entries).length) throw new Error("文件中没有可选动作。");
                setImported(input);
                setError("");
              } catch (err) {
                setError(String(err));
              }
            }}
          />
        </label>
        {imported && (
          <select
            aria-label="选择导入的动作"
            className="control max-w-48"
            value=""
            onChange={(e) => open(e.target.value)}
          >
            <option value="" disabled>
              选择文件中的动作
            </option>
            {Object.keys(imported.entries).map((id) => (
              <option key={id} value={"import:" + id}>
                {id}
              </option>
            ))}
          </select>
        )}
        <IconButton
          icon={Undo2}
          label="撤销"
          disabled={!past.length}
          onClick={() => travel(false)}
        />
        <IconButton
          icon={Redo2}
          label="重做"
          disabled={!future.length}
          onClick={() => travel(true)}
        />
        <label className="ml-auto flex min-w-0 items-center gap-2 text-xs text-zinc-400">
          动作名
          <input
            className="control w-32"
            value={alias}
            readOnly={!!binding}
            onBlur={() => {
              merge.current = "";
            }}
            onChange={(e) => change({ ...draft, alias: e.target.value }, "name")}
          />
        </label>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-2">
        <div className="grid min-h-80 shrink-0 flex-1 gap-2 md:grid-cols-[10rem_minmax(0,1fr)_15rem] md:grid-rows-[minmax(0,1fr)]">
          <aside className="order-2 space-y-1 overflow-y-auto rounded-xl bg-zinc-950/50 p-2 md:order-1">
            <h3 className="mb-2 px-1 text-sm font-semibold">
              骨骼 <span className="text-xs text-zinc-400">{bones.length}</span>
            </h3>
            {bones.map((b, i) => (
              <button
                key={b.name}
                type="button"
                title={b.name}
                aria-pressed={index === i}
                className="action w-full justify-start px-1 text-xs"
                onClick={() => pick(i)}
              >
                <Bone size={14} />
                <span className="truncate">{labels[b.name] ?? b.name}</span>
                {!!tracks[b.name] && (
                  <Diamond size={10} className="ml-auto fill-emerald-400 text-emerald-400" />
                )}
              </button>
            ))}
          </aside>
          <div className="order-1 grid min-h-80 min-w-0 md:order-2">
            <ModelViewport
              model={model}
              selection={selection}
              select={(s) => pick(s.bone)}
              change={() => {}}
              reset={0}
              animation={{ pose, playing, record }}
            />
          </div>
          <aside className="order-3 space-y-3 overflow-y-auto rounded-xl border border-ink/10 p-3">
            <h3 className="truncate text-sm font-semibold">
              {title} · {titles[channel]}{" "}
              <span className="text-xs text-emerald-300">{selected ? "关键帧" : ""}</span>
            </h3>
            <div className="grid grid-cols-3 gap-1 rounded-lg bg-zinc-950 p-1">
              {channels.map((c) => (
                <button
                  type="button"
                  key={c}
                  aria-pressed={channel === c}
                  className="action min-h-7 px-1 text-xs"
                  onClick={() => {
                    setChannel(c);
                    seek(round(time));
                  }}
                >
                  {titles[c]}
                </button>
              ))}
            </div>
            {selected && !playing ? (
              <FrameOptions
                frame={selected}
                change={(frame, key) =>
                  change({ ...draft, clip: editFrame(clip, name, channel, time, frame) }, key)
                }
              />
            ) : (
              <div className="grid grid-cols-3 gap-1">
                {value.map((n, i) => (
                  <label key={i} className="grid gap-1 text-xs text-zinc-400">
                    {"XYZ"[i]}
                    {channel === "rotation" ? " °" : channel === "scale" ? " 倍" : ""}
                    <input
                      type="number"
                      className="control w-full px-1 text-xs"
                      value={round(n)}
                      disabled={playing}
                      step={channel === "scale" ? 0.1 : channel === "rotation" ? 5 : 0.5}
                      onFocus={(e) => e.target.select()}
                      onBlur={() => {
                        merge.current = "";
                      }}
                      onChange={(e) => {
                        if (!Number.isFinite(e.target.valueAsNumber)) return;
                        const v = [...value] as V3;
                        v[i] = e.target.valueAsNumber;
                        record(channel, v, "axis" + i);
                      }}
                    />
                  </label>
                ))}
              </div>
            )}
            <div className="flex items-center gap-1">
              <button
                type="button"
                className="action ghost-outline flex-1 px-1 text-xs"
                disabled={playing || !!selected}
                onClick={() => record(channel, value)}
              >
                <Diamond size={12} />
                加关键帧
              </button>
              <IconButton
                label="复制此帧"
                icon={Copy}
                disabled={!selected || playing}
                onClick={() => selected && setCopied({ channel, frame: selected })}
              />
              <IconButton
                label="删除此帧"
                icon={Trash2}
                danger
                disabled={!selected || playing}
                onClick={() => change({ ...draft, clip: editFrame(clip, name, channel, time) })}
              />
            </div>
            {copied && (
              <button
                type="button"
                className="action w-full text-xs"
                disabled={playing}
                onClick={() => {
                  setChannel(copied.channel);
                  change({
                    ...draft,
                    clip: editFrame(clip, name, copied.channel, time, copied.frame),
                  });
                }}
              >
                粘贴{titles[copied.channel]}到当前时间
              </button>
            )}
            {selected && !playing && (
              <label className="flex items-center justify-between gap-2 text-xs text-zinc-400">
                移至（秒）
                <input
                  className="control w-24"
                  type="number"
                  step=".05"
                  min={0}
                  max={length}
                  value={moveInput ?? time}
                  onChange={(e) => setMoveInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") e.currentTarget.blur();
                  }}
                  onBlur={() => {
                    if (moveInput) moveKey(Number(moveInput));
                    setMoveInput(undefined);
                  }}
                />
              </label>
            )}
            {!playing && (
              <AnimationDetails
                clip={clip}
                desc={files.desc}
                time={time}
                seek={seek}
                change={(clip, key) => change({ ...draft, clip }, key)}
              />
            )}
            <div className="space-y-2 border-t border-ink/10 pt-3">
              <label className="grid gap-1 text-xs text-zinc-400">
                游戏内播放条件
                <select
                  className="control w-full"
                  value={trigger}
                  onChange={(e) => change({ ...draft, trigger: e.target.value as Trigger })}
                >
                  {Object.entries(playback).map(
                    ([k, text]) =>
                      (k !== "preserve" || binding) && (
                        <option key={k} value={k}>
                          {text}
                        </option>
                      ),
                  )}
                </select>
              </label>
              <select
                aria-label="循环方式"
                className="control w-full"
                value={String(loop)}
                onChange={(e) =>
                  change({
                    ...draft,
                    clip: {
                      ...clip,
                      loop:
                        e.target.value === "hold_on_last_frame"
                          ? "hold_on_last_frame"
                          : e.target.value === "true",
                    },
                  })
                }
              >
                <option value="true">循环播放</option>
                <option value="false">只播一次</option>
                <option value="hold_on_last_frame">停在最后一帧</option>
              </select>
            </div>
          </aside>
        </div>
        <div className="shrink-0 space-y-2 rounded-xl border border-ink/10 bg-zinc-950/50 p-2">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <IconButton icon={SkipBack} label="回到开头" onClick={() => seek(0)} />
            <button
              type="button"
              className="action primary min-h-8 text-xs"
              disabled={!all.length && !events.length}
              onClick={play}
            >
              {playing ? <Pause size={14} /> : <Play size={14} />}
              {playing ? "暂停" : "预览"}
            </button>
            <select
              aria-label="预览速度"
              className="control min-h-8 px-1 text-xs"
              value={speed}
              onChange={(e) => setSpeed(Number(e.target.value))}
            >
              {[0.25, 0.5, 1, 1.5, 2].map((n) => (
                <option key={n} value={n}>
                  {n}×
                </option>
              ))}
            </select>
            <span className="font-mono tabular-nums text-emerald-300">{time.toFixed(3)} s</span>
            <label className="ml-auto flex items-center gap-1 text-zinc-400">
              时长
              <input
                type="number"
                min=".01"
                step=".1"
                className="control min-h-8 w-20 px-1 text-xs"
                value={lengthInput ?? length}
                onChange={(e) => setLengthInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") e.currentTarget.blur();
                }}
                onBlur={() => {
                  const n = Number(lengthInput);
                  setLengthInput(undefined);
                  if (lengthInput === undefined || n === length) return;
                  if (!Number.isFinite(n) || n <= 0 || n < last) {
                    setError("时长须大于 0，且不能短于最后一帧 " + last + " 秒。");
                    return;
                  }
                  change({ ...draft, clip: { ...clip, length: n } });
                  seek(Math.min(n, time));
                }}
              />
              秒
            </label>
          </div>
          <div className="grid grid-cols-[3rem_minmax(0,1fr)] items-center gap-x-2 gap-y-1 pr-2 text-xs">
            <span className="text-center text-zinc-400">时间</span>
            <div>
              <div className="flex justify-between font-mono text-[10px] text-zinc-400">
                {[0, 0.25, 0.5, 0.75, 1].map((n) => (
                  <span key={n}>{round(n * length)}</span>
                ))}
              </div>
              <input
                type="range"
                aria-label="时间轴"
                min={0}
                max={length}
                step="any"
                value={time}
                onChange={(e) => seek(round(e.target.valueAsNumber))}
                className="block w-full accent-emerald-400"
              />
            </div>
            {!!events.length && (
              <>
                <span className="text-center text-amber-300">事件</span>
                <div className="relative h-6 rounded bg-ink/5">
                  {Array.from(new Set(events), (t) => (
                    <button
                      key={t}
                      type="button"
                      className="absolute top-0 size-6 -translate-x-1/2 text-amber-300"
                      title={"事件 " + t + " 秒"}
                      style={{ left: (t / length) * 100 + "%" }}
                      onClick={() => seek(t)}
                    >
                      ◆
                    </button>
                  ))}
                </div>
              </>
            )}
            {channels.map((c) => (
              <div key={c} className="contents">
                <button
                  type="button"
                  className="action min-h-6 px-1 text-xs"
                  aria-pressed={channel === c}
                  onClick={() => {
                    setChannel(c);
                    seek(round(time));
                  }}
                >
                  {titles[c]}
                </button>
                <div
                  className="relative h-6 cursor-crosshair rounded bg-ink/5"
                  style={{
                    backgroundImage: "linear-gradient(to right, #93969f30 1px, transparent 1px)",
                    backgroundSize: "10% 100%",
                  }}
                  onClick={(e) => {
                    const r = e.currentTarget.getBoundingClientRect();
                    setChannel(c);
                    seek(round((length * (e.clientX - r.left)) / r.width));
                  }}
                >
                  <div
                    className="pointer-events-none absolute inset-y-0 w-px bg-emerald-400"
                    style={{ left: (time / length) * 100 + "%" }}
                  />
                  {tracks[name]?.[c]?.map((f) => (
                    <button
                      key={f.time}
                      type="button"
                      className="absolute top-0 grid size-6 -translate-x-1/2 place-items-center"
                      title={titles[c] + " · " + f.time + " 秒"}
                      aria-label={titles[c] + "关键帧 " + f.time + " 秒"}
                      style={{ left: (f.time / length) * 100 + "%" }}
                      onClick={(e) => {
                        e.stopPropagation();
                        setChannel(c);
                        seek(f.time);
                      }}
                    >
                      <Diamond
                        size={12}
                        className={
                          channel === c && time === f.time
                            ? "fill-emerald-400 text-emerald-200"
                            : "fill-zinc-400 text-zinc-300"
                        }
                      />
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-ink/10 p-3">
        <p
          role="status"
          className={
            "mr-auto min-w-44 flex-1 break-words text-xs " +
            (error || unknown.length ? "text-amber-300" : "text-zinc-400")
          }
        >
          {error ||
            (unknown.length
              ? "模型中找不到骨骼 " + unknown.join("、") + "，对应轨道将原样保留。"
              : !all.length && !events.length
                ? "试试「新建或打开动作」里的点头模板，或选骨骼，在两个时间点设置不同角度。"
                : binding?.shared
                  ? "此动画由多个引用共用，保存时将为当前动作创建副本。"
                  : !files.png
                    ? "缺少模型贴图，预览使用示例贴图。"
                    : all.length +
                      " 个关键帧 · 点击菱形选帧，修改数值自动记帧。预览只播放当前动作。")}
        </p>
        <button type="button" className="action" onClick={cancel}>
          取消
        </button>
        <button type="button" className="action primary" disabled={!valid} onClick={save}>
          保存并绑定
        </button>
      </div>
    </Panel>
  );
}
