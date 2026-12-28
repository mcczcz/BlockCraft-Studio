import { type Frame, type Vector, type Clip, eventKeys } from "./entityAnimation.js";
import { type Row, isRow, obj } from "./blockLoot.js";
import { JsonField } from "./ComponentOptions.js";
import { NumberField } from "./DefinitionForm.js";
import { MolangButton } from "./MolangEditor.js";

export function FrameOptions({
  frame,
  change,
}: { frame: Frame; change: (frame: Frame, key?: string) => void }) {
  function edit(patch: Partial<Frame>, key?: string) {
    change({ ...frame, ...patch, original: undefined }, key);
  }
  function vector(field: "pre" | "value", v: Vector) {
    return (
      <div className="space-y-1">
        <span>{field === "pre" ? "到达前 · pre" : "当前及离开后 · post"}</span>
        {v.map((x, i) => (
          <div className="flex items-center gap-2" key={i}>
            {"XYZ"[i]}
            <input
              aria-label={field + " " + "XYZ"[i]}
              className="control w-full font-mono text-xs"
              spellCheck={false}
              value={x}
              onChange={(e) => {
                const text = e.target.value;
                const next = [...v] as Vector;
                next[i] =
                  text !== "" && Number.isFinite(Number(text)) && String(Number(text)) === text
                    ? Number(text)
                    : text;
                edit({ [field]: next }, field + i);
              }}
            />
            <MolangButton value={x} change={(text) => {
              const next = [...v] as Vector;
              next[i] = text;
              edit({ [field]: next }, field + i);
            }} />
          </div>
        ))}
      </div>
    );
  }
  return (
    <div className="space-y-2 text-xs">
      <select
        className="control w-full"
        aria-label="插值曲线"
        value={frame.mode ?? ""}
        onChange={(e) => edit({ mode: (e.target.value || undefined) as Frame["mode"] })}
      >
        <option value="">默认线性插值</option>
        <option value="linear">线性 · linear</option>
        <option value="catmullrom">平滑 · Catmull-Rom</option>
      </select>
      <label className="flex gap-2">
        <input
          type="checkbox"
          checked={!!frame.pre}
          onChange={(e) => edit({ pre: e.target.checked ? frame.value : undefined })}
        />
        单独设置到达前的值
      </label>
      {frame.pre && vector("pre", frame.pre)}
      {vector("value", frame.value)}
      <p className="text-zinc-400">
        各轴可填数值或 Molang。预览中表达式使用默认姿势，实际效果以游戏内为准。
      </p>
    </div>
  );
}

const labels = { particle_effects: "粒子", sound_effects: "音效", timeline: "时间线" };
type EventKey = keyof typeof labels;
function entries(value: unknown): unknown[] {
  return value === undefined ? [] : Array.isArray(value) ? value : [value];
}
function setAt(map: Row, key: string, list: unknown[]) {
  const next = { ...map };
  if (!list.length) delete next[key];
  else next[key] = list.length === 1 && !Array.isArray(map[key]) ? list[0] : list;
  return next;
}
export function AnimationDetails({
  clip,
  desc,
  time,
  seek,
  change,
}: {
  clip: Clip;
  desc: Row;
  time: number;
  seek: (time: number) => void;
  change: (clip: Clip, key?: string) => void;
}) {
  const settings = clip.settings ?? {};
  function patch(key: string, value: unknown, merge?: string) {
    const next = { ...settings };
    if (value === undefined) delete next[key];
    else next[key] = value;
    change({ ...clip, settings: next }, merge);
  }
  function events(key: EventKey) {
    const map = obj(settings[key]);
    const times = Object.keys(map).sort((a, b) => Number(a) - Number(b));
    const at = (n: number) => times.find((t) => Number(t) === n) ?? String(n);
    const commit = (next: Row, merge?: string) =>
      patch(key, Object.keys(next).length ? next : undefined, merge);
    const options = Object.keys(obj(desc[key]));
    const target = at(time);
    return (
      <div className="space-y-2" key={key}>
        <button
          className="action ghost-outline w-full text-xs"
          type="button"
          onClick={() =>
            commit(
              setAt(map, target, [
                ...entries(map[target]),
                key === "timeline" ? "" : { effect: options[0] ?? "" },
              ]),
            )
          }
        >
          ＋ {time} 秒添加{labels[key]}
        </button>
        <datalist id={"aliases-" + key}>
          {options.map((alias) => (
            <option key={alias}>{alias}</option>
          ))}
        </datalist>
        {times.flatMap((t) => {
          const list = entries(map[t]);
          return list.map((v, i) => {
            const id = key + t + "-" + i;
            const replace = (value: unknown, field?: string) =>
              commit(
                setAt(
                  map,
                  t,
                  list.map((old, j) => (i === j ? value : old)),
                ),
                field ? id + field : undefined,
              );
            const remove = () =>
              setAt(
                map,
                t,
                list.filter((_, j) => i !== j),
              );
            function input(field: string, label: string) {
              return (
                <label className="grid gap-1">
                  {label}
                  <input
                    className="control w-full text-xs"
                    list={field === "effect" ? "aliases-" + key : undefined}
                    value={String(obj(v)[field] ?? "")}
                    onChange={(e) => {
                      const next = { ...obj(v), [field]: e.target.value };
                      if (field !== "effect" && !e.target.value) delete next[field];
                      replace(next, field);
                    }}
                  />
                </label>
              );
            }
            return (
              <div className="space-y-1 rounded-lg border border-ink/10 p-2" key={id}>
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    className="action px-1 text-emerald-300"
                    onClick={() => seek(Number(t))}
                  >
                    {labels[key]} · {t}s
                  </button>
                  <button
                    type="button"
                    className="action danger px-1"
                    onClick={() => commit(remove())}
                  >
                    删除
                  </button>
                </div>
                <NumberField
                  label="触发时间（秒）"
                  value={Number(t)}
                  max={clip.length}
                  step="any"
                  onChange={(n) => {
                    const dest = at(n);
                    commit(setAt(remove(), dest, [...entries(map[dest]), v]));
                    seek(n);
                  }}
                />
                {key === "timeline" && typeof v === "string" ? (
                  <div className="flex gap-2">
                  <input
                    className="control w-full text-xs"
                    aria-label="时间线 Molang"
                    value={v}
                    onChange={(e) => replace(e.target.value, "script")}
                  />
                  <MolangButton value={v} change={(text) => replace(text, "script")} />
                  </div>
                ) : isRow(v) && key !== "timeline" ? (
                  <>
                    {input("effect", "效果别名")}
                    {input("locator", "定位点")}
                    {key === "particle_effects" && (
                      <>
                        {input("pre_effect_script", "初始化 Molang")}
                        <label className="flex gap-1">
                          <input
                            type="checkbox"
                            checked={v.bind_to_actor !== false}
                            onChange={(e) => replace({ ...v, bind_to_actor: e.target.checked })}
                          />
                          跟随实体
                        </label>
                      </>
                    )}
                  </>
                ) : (
                  <JsonField label={labels[key]} value={v} change={replace} />
                )}
              </div>
            );
          });
        })}
      </div>
    );
  }
  const count = eventKeys.reduce(
    (sum, key) =>
      sum + Object.values(obj(settings[key])).reduce<number>((n, v) => n + entries(v).length, 0),
    0,
  );
  return (
    <div className="space-y-2 text-xs">
      <details className="space-y-2">
        <summary className="cursor-pointer text-emerald-300">粒子、音效和时间线 · {count}</summary>
        <p className="text-zinc-400">效果别名需在客户端实体中注册。预览不触发事件。</p>
        {eventKeys.map(events)}
      </details>
      <details className="space-y-2">
        <summary className="cursor-pointer">播放逻辑 · Molang</summary>
        {["anim_time_update", "blend_weight", "start_delay", "loop_delay"].map((key) => (
          <div className="flex items-end gap-2" key={key}>
            <label className="grid min-w-0 flex-1 gap-1">
            {key}
            <input
              className="control w-full font-mono text-xs"
              value={String(settings[key] ?? "")}
              onChange={(e) => patch(key, e.target.value || undefined, key)}
            />
            </label>
            <MolangButton value={String(settings[key] ?? "")} change={(text) => patch(key, text, key)} />
          </div>
        ))}
        <label className="flex gap-2">
          <input
            type="checkbox"
            checked={settings.override_previous_animation === true}
            onChange={(e) => patch("override_previous_animation", e.target.checked)}
          />
          覆盖先前动画
        </label>
      </details>
    </div>
  );
}
