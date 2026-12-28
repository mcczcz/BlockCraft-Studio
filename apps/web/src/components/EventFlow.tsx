import { useState, type ReactNode } from "react";
import { ArrowDown, ArrowDownUp, Code2, Dices, Filter, GitFork, Link2, Play, Workflow } from "lucide-react";
import { useUnsavedDraft } from "../store/draftGuard.js";
import { type Row, isRow, obj, rows, str } from "./blockLoot.js";
import { AddName, without } from "./DefinitionControls.js";
import { NumberField } from "./DefinitionForm.js";
import { EventFilters, filterTitle, initialFilter } from "./EventFilters.js";
import { Panel } from "./Panel.js";

const kinds = { sequence: "顺序步骤", randomize: "随机分支" };
type Kind = keyof typeof kinds;
type Step = { kind: Kind; index: number };
type Path = Step[];
type Props = {
  events: Row;
  change: (next: Row) => void;
  actions: (event: Row, change: (value: Row) => void) => ReactNode;
};
const pathId = (path: Path) => path.map(({ kind, index }) => kind + index).join("/");
const children = (node: Row, kind: Kind) => {
  const value = node[kind];
  return rows(value) ? value : [];
};
function replaceNode(root: Row, path: Path, next: Row): Row {
  const head = path[0];
  if (!head) return next;
  const list = children(root, head.kind).map((child, i) =>
    i === head.index ? replaceNode(child, path.slice(1), next) : child);
  return { ...root, [head.kind]: list };
}
const triggerName = (node: Row) => str(node.trigger) || str(obj(node.trigger).event);
const localTarget = (node: Row) => !obj(node.trigger).target || obj(node.trigger).target === "self";
function summary(node: Row) {
  const parts: string[] = [];
  for (const action of ["add", "remove"]) {
    const groups = obj(node[action]).component_groups;
    if (Array.isArray(groups)) parts.push((action === "add" ? "启用 " : "移除 ") + groups.join("、"));
  }
  for (const [key, value] of Object.entries(obj(node.set_property))) {
    parts.push(key + " ← " + String(value));
  }
  if (node.queue_command) parts.push("执行命令");
  const extra = Object.keys(node).filter((key) =>
    !["weight", "trigger", "filters", "add", "remove", "set_property", "queue_command", "sequence", "randomize"].includes(key));
  if (extra.length) parts.push(extra.join(" · "));
  return parts;
}

type DiagramProps = {
  node: Row;
  title: string;
  path: Path;
  selected: string;
  select: (path: Path) => void;
  add: (path: Path, kind: Kind) => void;
  events: Row;
  jump: (name: string) => void;
};
function Diagram(props: DiagramProps) {
  const { node, title, path, selected, select, events, jump } = props;
  const id = pathId(path);
  const target = triggerName(node);
  const linked = localTarget(node) && isRow(events[target]);
  const parts = summary(node);
  return (
    <div className="flex w-max flex-col items-center">
      <button type="button" aria-pressed={selected === id} onClick={() => select(path)}
        ref={(element) => {
          if (element && selected === id && element.dataset.selected !== id) {
            element.dataset.selected = id;
            element.scrollIntoView({ block: "nearest", inline: "nearest" });
          } else if (element && selected !== id) delete element.dataset.selected;
        }}
        className={"w-60 space-y-2 break-all rounded-xl border bg-zinc-900 p-3 text-left shadow-sm transition-colors " +
          (selected === id ? "border-emerald-400 ring-2 ring-emerald-400/15" : "border-ink/15 hover:border-emerald-400/60")}>
        <span className="flex items-center gap-2 text-sm font-semibold text-emerald-300">
          {!path.length ? <Play size={15}/> : path.at(-1)?.kind === "randomize" ? <Dices size={16}/> : <ArrowDownUp size={15}/>}
          {title}
        </span>
        {node.filters !== undefined && (
          <span className="flex items-center gap-1 rounded-md bg-amber-400/10 px-2 py-1 text-xs text-amber-300">
            <Filter className="shrink-0" size={13}/> {filterTitle(node.filters)}
          </span>
        )}
        {parts.map((part, i) => <span className="block text-xs text-zinc-300" key={i}>{part}</span>)}
        {!parts.length && !target && !node.sequence && !node.randomize &&
          <span className="block text-xs text-zinc-400">选择节点配置响应</span>}
      </button>
      {target && (
        <>
          <span className="h-4 border-l border-dashed border-sky-300"/>
          <button type="button" disabled={!linked} className="flex max-w-60 items-center gap-2 break-all rounded-lg border border-sky-300/30 bg-zinc-900 px-3 py-2 text-xs text-sky-300"
            onClick={() => jump(target)}>
            <Link2 size={14}/> 触发 {target}{linked ? " ↗" : localTarget(node) ? "（未定义）" : "（其他目标）"}
          </button>
        </>
      )}
      {(["sequence", "randomize"] as const).map((kind) => {
        const list = children(node, kind);
        if (!list.length) return null;
        const random = kind === "randomize";
        const weight = (child: Row) => Number(child.weight ?? 1);
        const total = list.reduce((sum, item) => sum + weight(item), 0);
        return (
          <div className="flex flex-col items-center" key={kind}>
            <span className="h-4 border-l border-ink/30"/>
            <span className="chip bg-zinc-900">{random ? <GitFork size={14}/> : <ArrowDown size={14}/>}
              {random ? "按权重选一项" : "依次执行"}</span>
            <div className={random ? "flex items-start pt-4 relative before:absolute before:left-1/2 before:top-0 before:h-4 before:border-l before:border-ink/30" : ""}>
              {list.map((child, index) => (
                <div key={index} className="relative flex flex-col items-center px-2">
                  {random && list.length > 1 && <span className={"absolute top-0 border-t border-ink/30 " +
                    (index === 0 ? "left-1/2 right-0" : index === list.length - 1 ? "left-0 right-1/2" : "inset-x-0")} />}
                  <span className="h-3 border-l border-ink/30"/>
                  <ArrowDown size={14} className="-mt-2 mb-1 text-zinc-400"/>
                  <Diagram {...props} node={child} path={[...path, { kind, index }]}
                    title={kinds[kind] + " " + (index + 1) + (random && total > 0
                      ? " · " + Number((weight(child) * 100 / total).toFixed(1)) + "%" : "")} />
                </div>
              ))}
            </div>
          </div>
        );
      })}
      {selected === id && (
        <div className="mt-2 flex gap-1 rounded-lg border border-ink/10 bg-zinc-900 p-1">
          <button type="button" className="action text-xs" disabled={node.sequence !== undefined && !rows(node.sequence)}
            onClick={() => props.add(path, "sequence")}>＋ 顺序步骤</button>
          <button type="button" className="action text-xs" disabled={node.randomize !== undefined && !rows(node.randomize)}
            onClick={() => props.add(path, "randomize")}>＋ 随机分支</button>
        </div>
      )}
    </div>
  );
}

function FlowEditor({ events, change, actions, close }: Props & { close: () => void }) {
  const [draft, setDraft] = useState(events);
  const [name, setName] = useState(Object.keys(events).find((key) => isRow(events[key])) ?? "");
  const [path, select] = useState<Path>([]);
  const [creating, setCreating] = useState(!name);
  const [source, setSource] = useState(false);
  const root = obj(draft[name]);
  const at = (route: Path) => route.reduce((node, step) => children(node, step.kind)[step.index]!, root);
  const current = at(path);
  const step = path.at(-1);
  const dirty = draft !== events;
  useUnsavedDraft(dirty);
  function jump(id: string) {
    setName(id);
    select([]);
    setCreating(false);
    setSource(false);
  }
  function edit(route: Path, next: Row) {
    setDraft({ ...draft, [name]: replaceNode(root, route, next) });
  }
  const update = (next: Row) => edit(path, next);
  function add(route: Path, kind: Kind) {
    const parent = at(route);
    const list = children(parent, kind);
    const next = kind === "randomize" ? { weight: 1 } : {};
    edit(route, { ...parent, [kind]: [...list, next] });
    select([...route, { kind, index: list.length }]);
    setSource(false);
  }
  const parentPath = path.slice(0, -1);
  const parent = at(parentPath);
  const siblings = step ? children(parent, step.kind) : [];
  function move(to?: number) {
    if (!step) return;
    if (to === undefined && !window.confirm("移除此节点及下方所有子节点？")) return;
    const list = siblings.slice();
    list.splice(step.index, 1);
    if (to !== undefined) list.splice(to, 0, current);
    edit(parentPath, list.length ? { ...parent, [step.kind]: list } : without(parent, step.kind));
    select(to === undefined ? parentPath : [...parentPath, { ...step, index: to }]);
  }
  const target = triggerName(current);
  const linkable = current.trigger === undefined || typeof current.trigger === "string" ||
    (isRow(current.trigger) && localTarget(current));
  const names = Object.keys(draft).filter((key) => isRow(draft[key]));
  return (
    <Panel title="实体事件流程图" layout="editor" onClose={() => {
      if (!dirty || window.confirm("放弃流程图中尚未应用的修改？")) close();
    }}>
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-ink/10 px-4 py-2">
        {!!names.length && <>
          <select className="control min-w-0 flex-1 font-mono" aria-label="当前事件" value={name}
            onChange={(e) => jump(e.target.value)}>
            {names.map((key) => <option key={key}>{key}</option>)}
          </select>
          <button type="button" className="action ghost-outline" aria-pressed={creating}
            onClick={() => setCreating(!creating)}>＋ 新事件</button>
          <button type="button" className="action" aria-pressed={source} onClick={() => setSource(!source)}>
            <Code2 size={16}/> JSON
          </button>
        </>}
        {creating && <div className="w-full">
          <AddName entries={draft} label="添加事件" placeholder="minecraft:entity_spawned"
            add={(key) => { setDraft({ ...draft, [key]: {} }); jump(key); }} />
        </div>}
      </div>
      {!name ? (
        <div className="grid flex-1 place-content-center justify-items-center gap-3 p-6 text-center">
          <Workflow size={36} className="text-emerald-300"/>
          <strong>从一个实体事件开始</strong>
          <p className="text-sm text-zinc-400">用上方输入框命名事件，或从实体生成时开始配置。</p>
          {!Object.hasOwn(draft, "minecraft:entity_spawned") &&
            <button type="button" className="action primary" onClick={() => {
              setDraft({ ...draft, "minecraft:entity_spawned": {} }); jump("minecraft:entity_spawned");
            }}>创建生成事件</button>}
        </div>
      ) : (
        <div className="grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)_minmax(0,1fr)] md:grid-cols-[minmax(0,1fr)_21rem] md:grid-rows-1">
          <div className="overflow-auto bg-zinc-950"
            style={{ backgroundImage: "radial-gradient(color-mix(in srgb, var(--studio-ink) 12%, transparent) 1px, transparent 1px)", backgroundSize: "18px 18px" }}>
            <div className="mx-auto w-max p-6">
              <Diagram node={root} title={name} path={[]} events={draft} jump={jump} add={add}
                selected={pathId(path)} select={(next) => { select(next); setSource(false); }} />
            </div>
          </div>
          <aside key={name + ":" + pathId(path)} className="space-y-4 overflow-auto border-t border-ink/10 p-4 md:border-l md:border-t-0">
            {source ? (
              <>
                <strong>当前事件 · JSON 预览</strong>
                <pre className="overflow-auto rounded-lg bg-zinc-950 p-3 text-xs">{JSON.stringify(root, null, 2)}</pre>
              </>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <strong>{step ? kinds[step.kind] + " " + (step.index + 1) : "事件入口"}</strong>
                  {step && <div className="flex">
                    <button className="action px-2" type="button" aria-label="上移节点" disabled={!step.index} onClick={() => move(step.index - 1)}>↑</button>
                    <button className="action px-2" type="button" aria-label="下移节点" disabled={step.index === siblings.length - 1} onClick={() => move(step.index + 1)}>↓</button>
                    <button className="action danger" type="button" onClick={() => move()}>移除</button>
                  </div>}
                </div>
                {step && <div className="flex flex-wrap gap-1">
                  <button type="button" className="action ghost-outline text-xs" onClick={() => select(parentPath)}>返回上层</button>
                  <button type="button" className="action ghost-outline text-xs" onClick={() => add(parentPath, step.kind)}>
                    ＋ 同级{kinds[step.kind]}
                  </button>
                </div>}
                {step?.kind === "randomize" && <NumberField label="随机权重" min={1} value={Number(current.weight ?? 1)}
                  onChange={(weight) => update({ ...current, weight })} />}
                <section className="space-y-2 border-t border-ink/10 pt-3">
                  <div className="flex items-center justify-between">
                    <strong className="text-sm">执行条件</strong>
                    {current.filters !== undefined ?
                      <button type="button" className="action danger text-xs" onClick={() => update(without(current, "filters"))}>移除条件</button> :
                      <button type="button" className="action text-emerald-300" onClick={() => update({ ...current, filters: initialFilter })}>＋ 添加条件</button>}
                  </div>
                  {current.filters !== undefined && <>
                    <EventFilters value={current.filters} change={(filters) => update({ ...current, filters })}/>
                    <p className="text-xs text-zinc-400">条件不成立时跳过此节点及其子节点。</p>
                  </>}
                </section>
                <section className="space-y-3 border-t border-ink/10 pt-3">
                  <strong className="block text-sm">节点响应</strong>
                  {actions(current, update)}
                  <label className="grid gap-1 text-xs text-zinc-400">触发其他事件
                    <select className="control w-full" value={target} disabled={!linkable}
                      onChange={(e) => {
                        const event = e.target.value;
                        const trigger = typeof current.trigger === "string" ? event : { ...obj(current.trigger), event };
                        update(event ? { ...current, trigger } : without(current, "trigger"));
                      }}>
                      <option value="">无</option>
                      {target && !names.includes(target) && <option value={target}>{target}</option>}
                      {names.map((key) => <option key={key} disabled={key === name}>{key}</option>)}
                    </select>
                  </label>
                  {!linkable && <p className="text-xs text-zinc-400">已保留自定义触发目标，请在完整响应中编辑。</p>}
                  <p className="text-xs leading-relaxed text-zinc-400">在图中添加顺序步骤或随机分支。可在实体编辑页定义组件组与属性，创建后即可在这里选择。</p>
                </section>
              </>
            )}
          </aside>
        </div>
      )}
      <footer className="flex shrink-0 items-center justify-end gap-2 border-t border-ink/10 px-4 py-2">
        <span className="mr-auto text-xs text-zinc-400">{dirty ? "草稿 · 尚未应用" : "选择节点编辑"}</span>
        <button type="button" className="action" onClick={close}>取消</button>
        <button type="button" className="action primary" disabled={!dirty} onClick={() => { change(draft); close(); }}>应用流程</button>
      </footer>
    </Panel>
  );
}

export function EventFlow(props: Props) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="action ghost-outline text-emerald-300" onClick={() => setOpen(true)}>
        <Workflow size={16}/> 事件流程图
      </button>
      {open && <FlowEditor {...props} close={() => setOpen(false)} />}
    </>
  );
}
