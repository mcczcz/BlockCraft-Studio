import { ArrowDown, ArrowUp, Blocks, GripVertical, Plus, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { useProjectStore } from "../../store/projectStore.js";
import { ItemSelector } from "../ItemSelector.js";
import { Panel } from "../Panel.js";
import {
  actions, events, newRule, readRules, renderRule, step, targets, validateRule,
  type Action, type Rule, type Step, type Trigger,
} from "./blockRules.js";
import { scriptInfo } from "./scriptProject.js";

interface Props { path: string; source: string; close: () => void }

export function ScriptBlocks({ path, source, close }: Props) {
  const fileRules = useMemo(() => readRules(source), [source]);
  const [selected, setSelected] = useState(-1);
  const [rule, setRule] = useState(() => newRule(source));
  const [dirty, setDirty] = useState(false);
  const [drag, setDrag] = useState<number>();
  const ui = useProjectStore((s) => !!scriptInfo(s.snapshot).ui);
  const current = fileRules[selected];
  const { event, steps } = rule;
  const error = validateRule(rule, ui);
  const code = renderRule(rule);
  function change(patch: Partial<Rule>) {
    setDirty(true);
    setRule({ ...rule, ...patch });
  }
  function update(index: number, patch: Partial<Step>) {
    change({ steps: steps.map((s, i) => i === index ? { ...s, ...patch } : s) });
  }
  function move(from: number, to: number) {
    const next = [...steps];
    next.splice(to, 0, ...next.splice(from, 1));
    change({ steps: next });
  }
  function discard() {
    return !dirty || window.confirm("放弃尚未写入的积木修改？");
  }
  function save() {
    const eol = source.includes("\r\n") ? "\r\n" : "\n";
    const block = code.replaceAll("\n", eol);
    const result = current
      ? source.slice(0, current.index) + block + source.slice(current.index + current.source.length)
      : source + (source ? eol : "") + block + eol;
    useProjectStore.getState().updateTextFile(path, result);
    close();
  }
  const entity = event === "hit" || event === "kill";
  return (
    <Panel title="脚本积木" layout="editor" onClose={() => { if (discard()) close(); }}>
      <div className="flex flex-wrap items-center gap-2 border-b border-ink/8 p-3 text-sm">
        <select className="control max-w-full" aria-label="选择积木规则" value={selected}
          onChange={(e) => {
            if (!discard()) return;
            const index = Number(e.target.value);
            setSelected(index);
            setDirty(false);
            setRule(fileRules[index]?.rule ?? newRule(source));
          }}>
          <option value={-1}>＋ 新增规则</option>
          {fileRules.map(({ rule: r, changed }, i) => (
            <option key={r.alias + i} value={i}>{i + 1} · {events[r.event]}{changed ? "（已手改）" : ""}</option>
          ))}
        </select>
        <code className="min-w-0 flex-1 truncate text-xs text-zinc-400">{path}</code>
      </div>
      <div className="grid min-h-0 flex-1 overflow-auto md:grid-cols-[1.1fr_1fr]">
        <div className="min-w-0 space-y-3 p-4 text-sm md:overflow-auto">
          <section className="space-y-3 rounded-xl border border-sky-400/20 bg-sky-400/5 p-3">
            <label className="flex items-center gap-3 font-medium text-sky-300">
              当
              <select className="control min-w-0 flex-1 text-zinc-200" value={event}
                onChange={(e) => change({ event: e.target.value as Trigger, target: "" })}>
                {Object.entries(events).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
              </select>
            </label>
            {event === "timer" && (
              <label className="flex flex-wrap items-center gap-2 text-xs">每
                <input type="number" className="control w-24" min={1} value={rule.ticks || ""}
                  onChange={(e) => change({ ticks: Number(e.target.value) })} />
                游戏刻对每位在线玩家执行一次
              </label>
            )}
          </section>
          <section className="ml-3 space-y-3 rounded-xl border border-amber-400/20 bg-amber-400/5 p-3">
            <h3 className="font-medium text-amber-300">如果同时满足</h3>
            {targets[event] && (entity ?
              <input className="control w-full" value={rule.target} placeholder="实体 ID，留空为任意实体"
                aria-label="实体 ID" onChange={(e) => change({ target: e.target.value })} /> :
              <ItemSelector label={(event === "use" ? "物品" : "方块") + "（留空不限）"} list="block-target"
                value={rule.target} change={(target) => change({ target })} />)}
            <label className="flex items-center gap-2 text-xs">玩家标签
              <input className="control min-w-0 flex-1" value={rule.tag} placeholder="留空不限"
                onChange={(e) => change({ tag: e.target.value })} />
            </label>
            <label className="flex items-center gap-2 text-xs">触发概率
              <input type="range" className="min-w-0 flex-1 accent-amber-400" min={1} max={100}
                value={rule.chance} onChange={(e) => change({ chance: Number(e.target.value) })} />
              <input className="control w-20" aria-label="概率百分比" type="number" min={0} max={100}
                value={rule.chance || ""} onChange={(e) => change({ chance: Number(e.target.value) })} /> %
            </label>
          </section>
          <div className="ml-6 space-y-2">
            {steps.map((item, i) => (
              <section key={i} onDragOver={(e) => e.preventDefault()} onDrop={(e) => {
                e.preventDefault();
                if (drag !== undefined) move(drag, i);
              }} className="space-y-2 rounded-xl border border-emerald-400/20 bg-emerald-400/5 p-3">
                <div className="flex items-center gap-1">
                  <span draggable onDragStart={(e) => {
                    e.dataTransfer.setData("text/plain", String(i));
                    setDrag(i);
                  }} onDragEnd={() => setDrag(undefined)} className="cursor-grab text-emerald-300" title="拖动排序">
                    <GripVertical size={16} />
                  </span>
                  <select className="control min-w-0 flex-1" aria-label={"动作 " + (i + 1)} value={item.kind}
                    onChange={(e) => update(i, step(e.target.value as Action))}>
                    {Object.entries(actions).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                  </select>
                  <button type="button" className="action px-1" aria-label="上移" disabled={!i}
                    onClick={() => move(i, i - 1)}><ArrowUp size={14} /></button>
                  <button type="button" className="action px-1" aria-label="下移" disabled={i === steps.length - 1}
                    onClick={() => move(i, i + 1)}><ArrowDown size={14} /></button>
                  <button type="button" className="action px-1" aria-label="移除动作" disabled={steps.length === 1}
                    onClick={() => change({ steps: steps.filter((_, j) => j !== i) })}><Trash2 size={14} /></button>
                </div>
                {item.kind === "give" ? (
                  <>
                    <ItemSelector label="给予物品" value={item.value} list={"give-" + i}
                      change={(value) => update(i, { value })} />
                    <label className="flex items-center gap-2 text-xs">数量
                      <input type="number" min={1} max={32767} className="control w-24" value={item.count || ""}
                        onChange={(e) => update(i, { count: Number(e.target.value) })} />
                    </label>
                  </>
                ) : (
                  <input className="control w-full" aria-label={actions[item.kind] + "内容"} value={item.value}
                    onChange={(e) => update(i, { value: e.target.value })} />
                )}
              </section>
            ))}
            <button type="button" className="action w-full text-emerald-300"
              onClick={() => change({ steps: [...steps, step("message")] })}>
              <Plus size={14} /> 添加动作
            </button>
          </div>
        </div>
        <div className="flex min-w-0 flex-col gap-3 bg-zinc-950/60 p-4 md:overflow-auto">
          <h3 className="flex items-center gap-2 text-sm font-semibold"><Blocks size={16} /> 生成代码</h3>
          <p className="text-xs leading-5 text-zinc-400">规则写入当前文件，可再次打开积木编辑。保留首尾标记以便识别。</p>
          <pre className="min-h-44 flex-1 overflow-auto whitespace-pre-wrap break-all font-mono text-xs leading-6 text-zinc-200">{code}</pre>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-ink/8 p-3">
        <p role="status" className="min-w-44 flex-1 text-xs text-amber-300">
          {current?.changed ? "这段代码已经手动修改，不能直接覆盖。可选择新增规则。" : error}
        </p>
        <button type="button" className="action" onClick={() => { if (discard()) close(); }}>取消</button>
        <button type="button" className="action primary" disabled={!!error || current?.changed || (!!current && !dirty)}
          onClick={save}>{current ? "更新规则" : "追加到脚本"}</button>
      </div>
    </Panel>
  );
}
