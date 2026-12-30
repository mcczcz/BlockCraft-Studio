import { useEffect, useMemo, useState } from "react";
import { Pause, Play, RotateCcw } from "lucide-react";
import { useProjectStore } from "../store/projectStore.js";
import { isRow, obj, str, type Row } from "./blockLoot.js";
import { geometry, modelFiles, starterTexture, template, type Model, type Selection } from "./entityModel.js";
import { readMachine } from "./entityMachine.js";
import { animationLibrary, condition, mix, weights, type Queries } from "./entitySimulation.js";
import { Panel } from "./Panel.js";
import { ModelViewport } from "./ModelViewport.js";

const number = (n: unknown, fallback: number) => typeof n === "number" && Number.isFinite(n) ? n : fallback;
export default function EntityPreview({ body, close }: { body: Row; close: () => void }) {
  const snapshot = useProjectStore((s) => s.snapshot);
  const [data] = useState(() => {
    const files = modelFiles(snapshot, str(obj(body.description).identifier));
    const library = animationLibrary(files);
    const states = readMachine(snapshot, body);
    let geo = template(files.nextId, true);
    if (files.file) {
      try { geo = geometry(files.file.list[files.file.index]); }
      catch { library.problems.push("无法解析绑定的模型，正在显示四足示例。"); }
    } else library.problems.push("未找到默认模型，正在使用四足示例。");
    if (!files.png) library.problems.push("未找到默认贴图，正在显示示例贴图。");
    const model: Model = { geo, texture: files.png ?? starterTexture(), version: "1.12.0" };
    return { model, states, ...library };
  });
  const { states, model, clips, controllers, animate, problems } = data;
  const [selection, select] = useState<Selection>({ bone: 0 });
  const [phase, setPhase] = useState(states[0]?.id ?? "");
  const [controller, setController] = useState("");
  const [viewState, setViewState] = useState("");
  const [auto, setAuto] = useState(true);
  const [manual, setManual] = useState<Queries>({});
  const [time, setTime] = useState(0);
  const [entered, setEntered] = useState(0);
  const [visualStart, setVisualStart] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [rate, setRate] = useState(1);
  const [speed, setSpeed] = useState(0);
  const [water, setWater] = useState(false);
  const [target, setTarget] = useState(false);
  const [hurt, setHurt] = useState(-1);
  const [collision, setCollision] = useState(true);
  const [player, setPlayer] = useState(false);
  const [night, setNight] = useState(false);
  const [bones, setBones] = useState(true);
  const [showRange, setShowRange] = useState(false);
  const [extra, setExtra] = useState<string[]>([]);
  const base = obj(body.components);
  const max = Math.max(1, number(obj(base["minecraft:health"]).max, 20));
  const [health, setHealth] = useState(max);
  const active = states.find((s) => s.id === phase);
  const groups = obj(body.component_groups);
  const components = { ...base };
  for (const group of [...(active?.groups ?? []), ...extra]) Object.assign(components, obj(groups[group]));
  const box = obj(components["minecraft:collision_box"]);
  const width = number(box.width, 0.6), height = number(box.height, 1.8);
  const scale = number(obj(components["minecraft:scale"]).value, 1);
  const ranged = obj(components["minecraft:behavior.ranged_attack"]);
  const distance = number(ranged.attack_radius, number(obj(ranged.attack_range).max, 0));
  const [radius, setRadius] = useState(distance || 2);
  const range = showRange ? radius : 0;
  const guides = useMemo(() => ({ width, height, scale, range, collision, player, night, bones }),
    [width, height, scale, range, collision, player, night, bones]);
  const queries = { health, max_health: max, modified_move_speed: speed, ground_speed: speed, is_moving: Number(speed > 0),
    has_target: Number(target), is_in_water: Number(water), is_on_ground: Number(!water),
    state_time: time - entered, life_time: time, hurt_time: Math.max(0, hurt + 0.5 - time),
    is_daytime: Number(!night), "property('studio:phase')": states.findIndex((s) => s.id === phase) };
  const checks = useMemo(() => active?.transitions.map((t) => ({ ...t, test: condition(t.when) })) ?? [], [active]);
  const next = checks.find((t) => t.test(queries) > 0 && states.some((s) => s.id === t.to));
  useEffect(() => {
    if (!playing) return;
    let frame = 0, before = performance.now();
    function tick(now: number) {
      if (now - before >= 30) {
        const delta = Math.min(100, now - before) * rate / 1000;
        setTime((t) => t + delta);
        before = now;
      }
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, rate]);
  useEffect(() => {
    if (next && playing && auto && time > entered) {
      setPhase(next.to); setEntered(time);
    }
  }, [next, playing, auto, time, entered]);
  const controllerData = controllers.get(controller);
  const visualStates = obj(controllerData?.states);
  const visual = obj(visualStates[viewState]);
  const visualQueries = { ...queries, state_time: time - visualStart };
  const visualChecks = useMemo(() => Array.isArray(visual.transitions) ? visual.transitions.flatMap((t) =>
    Object.entries(obj(t)).map(([to, expr]) => ({ to, test: condition(str(expr)) }))) : [], [visual.transitions]);
  const visualNext = visualChecks.find((t) => t.test(visualQueries) > 0 && isRow(visualStates[t.to]));
  useEffect(() => {
    if (auto && playing && visualNext && time > visualStart) {
      setViewState(visualNext.to); setVisualStart(time);
    }
  }, [visualNext, playing, auto, time, visualStart]);
  const playingWeights = auto ? { ...weights(animate, queries, clips),
    ...weights(visual.animations, visualQueries, clips) } : manual;
  if (auto && active?.animation && clips.has(active.animation)) playingWeights[active.animation] = 1;
  const pose = mix(clips, playingWeights, time - Math.max(entered, visualStart));
  function reset() {
    setTime(0); setEntered(0); setVisualStart(0); setHurt(-1);
    setPhase(states[0]?.id ?? "");
    setViewState(str(controllerData?.initial_state) || Object.keys(visualStates)[0] || "");
  }
  return (
    <Panel title="实体综合预览" layout="editor" onClose={close}>
      <div className="grid min-h-0 flex-1 gap-3 overflow-auto p-3 md:grid-cols-[1fr_19rem]">
        <div className="flex min-w-0 flex-col gap-3 md:min-h-0">
          <div className="flex flex-wrap items-center gap-1 text-xs">
            <button type="button" className="action" onClick={() => setPlaying(!playing)}>
              {playing ? <Pause size={14} /> : <Play size={14} />}{playing ? "暂停" : "播放"}
            </button>
            <button type="button" className="action" onClick={reset}><RotateCcw size={14} />重播</button>
            <select className="control" aria-label="播放速度" value={rate} onChange={(e) => setRate(Number(e.target.value))}>
              {[0.25, 0.5, 1, 1.5, 2].map((r) => <option key={r} value={r}>{r}×</option>)}
            </select>
            <span className="ml-auto font-mono tabular-nums">{time.toFixed(1)} s</span>
          </div>
          <div className="grid min-h-80 flex-1">
            <ModelViewport model={model} selection={selection} select={select} reset={0} guides={guides}
              change={() => {}} animation={{ pose, playing, record: () => {} }} />
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            {active && <span className="chip text-emerald-300">阶段 {phase}</span>}
            {bones && <span className="chip">骨骼 {model.geo.bones[selection.bone]?.name} · 橙色箭头为正前方</span>}
            <span className="chip">移动 {String(obj(components["minecraft:movement"]).value ?? "—")}</span>
            <span className="chip">伤害 {String(obj(components["minecraft:attack"]).damage ?? "—")}</span>
            {active?.event && <span className="chip">事件 {active.event}</span>}
            {active?.particle && <span className="chip">粒子 {active.particle}</span>}
            {active?.sound && <span className="chip">音效 {active.sound}</span>}
          </div>
          <p className="text-xs leading-5 text-zinc-400">仅模拟数值关键帧和常用条件。不会执行事件、脚本、粒子或音效，所有调节只影响预览。</p>
        </div>
        <div className="min-w-0 space-y-3 text-xs md:overflow-y-auto md:pr-1">
          {problems.map((p) => <p key={p} className="text-amber-300">{p}</p>)}
          <section className="surface space-y-3">
            <h3 className="font-semibold">模拟环境</h3>
            <label className="grid gap-1">生命值 {health} / {max}
              <input type="range" min={0} max={max} value={health} onChange={(e) => setHealth(Number(e.target.value))} />
            </label>
            <label className="grid gap-1">移动速度 {speed.toFixed(2)}
              <input type="range" min={0} max={2} step={0.01} value={speed} onChange={(e) => setSpeed(Number(e.target.value))} />
            </label>
            <div className="flex flex-wrap gap-1">
              <button type="button" className="action" onClick={() => setSpeed(0)}>待机</button>
              <button type="button" className="action" onClick={() => setSpeed(0.25)}>行走</button>
              <button type="button" className="action" onClick={() => setSpeed(1)}>奔跑</button>
              <button type="button" className="action" onClick={() => setHurt(time)}>受伤</button>
              <button type="button" className="action" aria-pressed={target} onClick={() => setTarget(!target)}>有目标</button>
              <button type="button" className="action" aria-pressed={water} onClick={() => setWater(!water)}>水中</button>
            </div>
            {!!states.length && <label className="grid gap-1">行为阶段
              <select className="control" value={phase} onChange={(e) => { setPhase(e.target.value); setEntered(time); }}>
                {states.map((s) => <option key={s.id}>{s.id}</option>)}
              </select>
            </label>}
            {checks.map((t, i) => <p className="break-all text-zinc-400" key={i}>
              → {t.to} · {!Number.isFinite(t.test(queries)) ? "条件暂不支持" : t.test(queries) ? "已满足" : "未满足"} · {t.when}
            </p>)}
            {!!Object.keys(groups).length && <details>
              <summary className="cursor-pointer">叠加组件组</summary>
              {Object.keys(groups).map((id) => <label key={id} className="mt-2 flex items-center gap-1 break-all">
                <input type="checkbox" checked={!!active?.groups.includes(id) || extra.includes(id)}
                  disabled={active?.groups.includes(id)}
                  onChange={(e) => setExtra(e.target.checked ? [...extra, id] : extra.filter((k) => k !== id))} />{id}
              </label>)}
            </details>}
          </section>
          <section className="surface space-y-2">
            <h3 className="font-semibold">控制器与动作混合</h3>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={auto} onChange={(e) => {
                if (auto) setManual(playingWeights);
                setAuto(e.target.checked);
              }} />自动判断状态与播放条件
            </label>
            {controllers.size > 0 && <select className="control w-full" aria-label="客户端控制器" value={controller}
              onChange={(e) => {
                const alias = e.target.value;
                setController(alias);
                const doc = controllers.get(alias);
                setViewState(str(doc?.initial_state) || Object.keys(obj(doc?.states))[0] || "");
                setVisualStart(time);
              }}>
              <option value="">选择客户端动画控制器</option>
              {[...controllers.keys()].map((alias) => <option key={alias}>{alias}</option>)}
            </select>}
            {controller && <select className="control w-full" aria-label="动画状态" value={viewState}
              onChange={(e) => { setViewState(e.target.value); setVisualStart(time); }}>
              {Object.keys(visualStates).map((id) => <option key={id}>{id}</option>)}
            </select>}
            {visualChecks.some((t) => !Number.isFinite(t.test(visualQueries))) &&
              <p className="text-amber-300">部分控制器条件暂不支持，可手动选择状态。</p>}
            {!clips.size && <p className="text-zinc-400">尚无已绑定的本地骨骼动画。</p>}
            {[...clips.keys()].map((alias) => (
              <label key={alias} className="grid gap-1 break-all">{alias} · {Math.round((playingWeights[alias] ?? 0) * 100)}%
                <input type="range" min={0} max={1} step={0.05} value={playingWeights[alias] ?? 0}
                  onChange={(e) => { setAuto(false); setManual({ ...playingWeights, [alias]: Number(e.target.value) }); }} />
              </label>
            ))}
          </section>
          <section className="surface space-y-2">
            <h3 className="font-semibold">尺寸与光照</h3>
            {([["碰撞箱 · " + width + " × " + height + " 格", collision, setCollision],
              ["玩家尺寸参照 · 0.6 × 1.8 格", player, setPlayer], ["夜间光照", night, setNight],
              ["骨骼名称与朝向", bones, setBones], ["攻击半径示意（格）", showRange, setShowRange]] as const)
              .map(([label, checked, toggle]) => <label key={label} className="flex items-center gap-2">
                <input type="checkbox" checked={checked} onChange={(e) => toggle(e.target.checked)} />{label}
              </label>)}
            {showRange && <input aria-label="示意半径" className="control w-full" type="number" min={0} step={0.5} value={radius}
              onChange={(e) => setRadius(Math.max(0, Number(e.target.value)))} />}
          </section>
        </div>
      </div>
    </Panel>
  );
}
