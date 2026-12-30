import { Boxes, ChevronRight, Network, Plus, Trash2 } from "lucide-react";
import { lazy, Suspense, useState } from "react";
import { useProjectStore } from "../store/projectStore.js";
import { useUnsavedDraft } from "../store/draftGuard.js";
import { isRow, obj, str, type Row } from "./blockLoot.js";
import { readMachine, saveMachine, state, type State } from "./entityMachine.js";
import { modelFiles } from "./entityModel.js";
import { Panel } from "./Panel.js";
import { MolangButton } from "./MolangEditor.js";

const Preview = lazy(() => import("./EntityPreview.js"));
const conditions = {
  "query.health <= query.max_health * 0.5": "生命值 ≤ 50%",
  "query.health <= query.max_health * 0.2": "生命值 ≤ 20%",
  "query.hurt_time > 0": "受到伤害",
  "query.state_time >= 3": "进入状态 3 秒后",
  "query.modified_move_speed > 0.01": "开始移动",
  "query.modified_move_speed <= 0.01": "停止移动",
  "query.has_target": "有目标",
  "!query.has_target": "失去目标",
  "query.is_in_water": "在水中",
};

type Props = { path: string; body: Row };

export function EntityStudio(props: Props) {
  const [mode, setMode] = useState<"states" | "preview">();
  const close = () => setMode(undefined);
  const activated = new Set<string>();
  function collect(value: unknown) {
    if (Array.isArray(value)) value.forEach(collect);
    else if (isRow(value)) {
      const ids = obj(value.add).component_groups;
      if (Array.isArray(ids)) for (const id of ids) activated.add(str(id));
      Object.values(value).forEach(collect);
    }
  }
  collect(props.body.events);
  const unused = Object.keys(obj(props.body.component_groups)).filter((g) => !activated.has(g));
  return (
    <section className="surface space-y-2">
      <h2 className="font-semibold">状态与预览</h2>
      <button className="action primary w-full" type="button" onClick={() => setMode("preview")}>
        <Boxes size={16} /> 综合预览
      </button>
      <button className="action ghost-outline w-full" type="button" onClick={() => setMode("states")}>
        <Network size={16} /> 编辑状态机
      </button>
      {!!unused.length && <details className="text-xs leading-5 text-amber-300">
        <summary className="cursor-pointer">{unused.length} 个组未找到启用事件</summary>
        <p className="break-all">{unused.join("、")}</p>
        <p className="text-zinc-400">仅检查本实体事件中的添加操作。</p>
      </details>}
      {mode === "states" && <Machine {...props} close={close} />}
      {mode === "preview" && <Suspense fallback={<p className="text-xs">正在加载预览…</p>}>
        <Preview body={props.body} close={close} />
      </Suspense>}
    </section>
  );
}

function Machine({ path, body, close }: Props & { close: () => void }) {
  const snapshot = useProjectStore((s) => s.snapshot);
  const [files] = useState(() => modelFiles(snapshot, str(obj(body.description).identifier)));
  const [original] = useState(() => readMachine(snapshot, body));
  const [states, setStates] = useState(original.length ? original : [state("normal")]);
  const [index, setIndex] = useState(0);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [dirty, setDirty] = useState(false);
  useUnsavedDraft(dirty);
  const current = states[index]!;
  const groupIds = Object.keys(obj(body.component_groups));
  const eventIds = Object.keys(obj(body.events)).filter((id) => !id.startsWith("studio:enter_"));
  function edit(next: State[]) {
    setDirty(true);
    setError("");
    setStates(next);
  }
  function change(patch: Partial<State>) {
    edit(states.map((s, i) => i === index ? { ...s, ...patch } : s));
  }
  function cancel() {
    if (!dirty || window.confirm("放弃尚未保存的状态机修改？")) close();
  }
  function save() {
    try {
      const next = saveMachine(snapshot, path, states);
      useProjectStore.getState().applySnapshot(next, path);
      close();
    } catch (err) { setError((err as Error).message); }
  }
  const missing = current.groups.filter((id) => !groupIds.includes(id));
  const available = states.filter((s) => s !== current);
  const invalid = !/^[a-z][a-z0-9_]*$/.test(name) || states.some((s) => s.id === name);
  return (
    <Panel layout="editor" title="实体状态机" onClose={cancel}>
      <div className="flex flex-wrap gap-2 border-b border-ink/10 p-3 text-xs">
        <input className="control min-w-0 flex-1" aria-label="新状态名称" placeholder="新状态英文名，例如 rage"
          value={name} onChange={(e) => setName(e.target.value.trim())} />
        <button type="button" className="action" disabled={invalid} onClick={() => {
          edit([...states, state(name)]); setIndex(states.length); setName("");
        }}><Plus size={14} /> 新增状态</button>
      </div>
      <div className="grid min-h-0 flex-1 overflow-auto md:grid-cols-[16rem_1fr]">
        <div className="space-y-2 bg-zinc-950/45 p-3 md:overflow-auto">
          <p className="text-xs text-zinc-400">状态流转 · 点击节点编辑</p>
          {states.map((s, i) => (
            <div key={s.id} className="space-y-1">
              <button type="button" className="action w-full justify-between" aria-pressed={index === i} onClick={() => setIndex(i)}>
                <span className="truncate">{s.id}</span>{i === 0 && <span className="chip">初始</span>}
              </button>
              {s.transitions.map(({ to, when }, j) => (
                <button type="button" key={j} onClick={() => setIndex(states.findIndex((t) => t.id === to))}
                  disabled={!states.some((t) => t.id === to)}
                  className="flex w-full items-center gap-1 pl-3 text-left text-xs text-zinc-400 hover:text-emerald-300">
                  <span className="min-w-0 flex-1 truncate" title={when}>{conditions[when as keyof typeof conditions] ?? when}</span>
                  <ChevronRight size={12} />{to}
                </button>
              ))}
            </div>
          ))}
          <p className="pt-3 text-xs leading-5 text-zinc-400">
            保存后写入行为包控制器和进入事件。选择动画或特效时，还会同步客户端阶段属性和资源包控制器。已有的其他控制器保留。
          </p>
        </div>
        <div className="min-w-0 space-y-4 p-4 text-sm md:overflow-auto">
          <div className="flex flex-wrap items-center gap-1">
            <strong className="mr-auto break-all font-mono text-emerald-300">{current.id}</strong>
            <button className="action text-xs" disabled={!index} type="button" onClick={() => {
              edit([current, ...available]); setIndex(0);
            }}>设为初始</button>
            <button className="action danger text-xs" disabled={states.length < 2} type="button" onClick={() => {
              if (!window.confirm("移除该状态、对应进入事件和指向它的连线？")) return;
              edit(available.map((s) => ({ ...s, transitions: s.transitions.filter((t) => t.to !== current.id) })));
              setIndex(0);
            }}>移除状态</button>
          </div>
          <section className="surface space-y-2">
            <h3 className="font-semibold">进入时启用的组件组</h3>
            <p className="text-xs text-zinc-400">{groupIds.length
              ? "其他状态已选、当前状态未选的组将移除。没有被状态机选中的组不受影响。"
              : "可以先在实体组件区添加组件组，再在此关联。"}</p>
            <div className="flex flex-wrap gap-2">
              {[...groupIds, ...missing].map((id) => (
                <label key={id} className="flex items-center gap-1 break-all text-xs">
                  <input type="checkbox" checked={current.groups.includes(id)}
                    onChange={(e) => change({ groups: e.target.checked ? [...current.groups, id] : current.groups.filter((g) => g !== id) })} />
                  {id}{missing.includes(id) && "（缺失）"}
                </label>
              ))}
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {([["event", "附加事件", eventIds],
                ["animation", "客户端动作", Object.keys(obj(files.desc.animations)).filter((k) => k !== "studio_phases")],
                ["particle", "粒子别名", Object.keys(obj(files.desc.particle_effects))],
                ["sound", "音效别名", Object.keys(obj(files.desc.sound_effects))]] as const).map(([key, label, choices]) => (
                <label key={key} className="grid min-w-0 gap-1 text-xs text-zinc-400">{label}
                  <select className="control min-w-0 text-zinc-200" value={current[key]} onChange={(e) => change({ [key]: e.target.value })}>
                    <option value="">{choices.length ? "无" : "暂无绑定"}</option>
                    {current[key] && !choices.includes(current[key]) && <option disabled value={current[key]}>{current[key]}（缺失）</option>}
                    {choices.map((id) => <option key={id} value={id}>{id}</option>)}
                  </select>
                </label>
              ))}
            </div>
          </section>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold">按顺序判断 · 首个满足时切换</h3>
            <button className="action text-xs" type="button" disabled={!available.length} onClick={() =>
              change({ transitions: [...current.transitions, { to: available[0]!.id, when: Object.keys(conditions)[0]! }] })}>
              <Plus size={14} /> 添加连线
            </button>
          </div>
          {!available.length && <p className="text-xs text-zinc-400">先新增第二个状态，再设置切换条件。</p>}
          {current.transitions.map(({ to, when }, i) => {
            function patch(next: { to?: string; when?: string }) {
              change({ transitions: current.transitions.map((t, j) => j === i ? { ...t, ...next } : t) });
            }
            return (
              <div key={i} className="space-y-2 rounded-xl border border-ink/10 p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-zinc-400">{i + 1} · 转到</span>
                  <select aria-label="目标状态" className="control min-w-0 flex-1" value={to} onChange={(e) => patch({ to: e.target.value })}>
                    {available.map((s) => <option key={s.id}>{s.id}</option>)}
                  </select>
                  <button type="button" className="action text-xs" disabled={!i} onClick={() => {
                    const list = [...current.transitions]; list.splice(i - 1, 0, ...list.splice(i, 1));
                    change({ transitions: list });
                  }}>上移</button>
                  <button type="button" className="action danger" aria-label="移除连线"
                    onClick={() => change({ transitions: current.transitions.filter((_, j) => i !== j) })}><Trash2 size={14} /></button>
                </div>
                <select className="control w-full" aria-label="预设条件" value={Object.hasOwn(conditions, when) ? when : ""}
                  onChange={(e) => patch({ when: e.target.value })}>
                  <option value="">自定义 Molang 条件</option>
                  {Object.entries(conditions).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                </select>
                <div className="flex gap-1">
                  <input className="control min-w-0 flex-1 font-mono text-xs" aria-label="切换条件" value={when}
                    onChange={(e) => patch({ when: e.target.value })} />
                  <MolangButton value={when} properties={Object.keys(obj(obj(body.description).properties))}
                    change={(v) => patch({ when: v })} />
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t border-ink/8 p-3">
        <p role="alert" className="min-w-36 flex-1 text-xs text-amber-300">{error}</p>
        <button className="action" type="button" onClick={cancel}>取消</button>
        <button className="action primary" type="button" onClick={save} disabled={!dirty}>保存并绑定</button>
      </div>
    </Panel>
  );
}
