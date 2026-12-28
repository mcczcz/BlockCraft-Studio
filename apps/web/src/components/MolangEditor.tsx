import { useState } from "react";
import { Braces, Code2, FunctionSquare, Plus, Undo2 } from "lucide-react";
import { useUnsavedDraft } from "../store/draftGuard.js";
import { Panel } from "./Panel.js";
import {
  type Expression, literal, operators, functions, parseExpression, formatExpression,
} from "./molangExpression.js";

const queries: Record<string, string> = {
  "query.health": "当前生命值", "query.max_health": "最大生命值",
  "query.ground_speed": "水平速度", "query.vertical_speed": "垂直速度",
  "query.is_on_ground": "站在地面", "query.is_in_water": "在水中",
  "query.is_sneaking": "潜行中", "query.is_sprinting": "疾跑中",
  "query.is_moving": "移动中", "query.is_alive": "存活",
  "query.is_baby": "幼体", "query.is_on_fire": "着火",
  "query.has_target": "有目标", "query.time_of_day": "一天中的时间",
  "query.anim_time": "动画时间", "query.life_time": "存活时间",
  "query.any_animation_finished": "任一动画结束",
  "query.all_animations_finished": "所有动画结束",
  "variable.speed": "变量 · speed",
};
const presets = {
  低生命值: "query.health < query.max_health * 0.3",
  地面移动: "query.is_on_ground && query.ground_speed > 0.1",
  周期摆动: "math.sin(query.anim_time * 360) * 15",
  速度权重: "math.clamp(query.ground_speed / 4, 0, 1)",
  状态切换: "query.is_sneaking ? 0.5 : 1",
};
const unary: Record<string,string> = { "!": "取反", neg: "负值", "?:": "条件选择" };

function wrap(op: string, input: Expression): Expression {
  if (op === "?:") return { op, args: [input, literal("1"), literal("0")] };
  if (op in unary) return { op, args: [input] };
  const n = functions[op]?.length ?? 3;
  const args = [input];
  while (args.length < n - 1) args.push(literal(args.length === n - 2 ? "1" : "0"));
  return { op, args };
}

type NodeProps = {
  node: Expression;
  label: string;
  choices: Record<string, string>;
  change: (next: Expression) => void;
};
function Block({ node, label, choices, change }: NodeProps) {
  const { op, value, args } = node;
  const fn = functions[op];
  const labels = fn?.slice(1) ?? (op === "?:" ? ["如果", "成立时", "否则"] :
    op in unary ? ["输入"] : ["左侧", "右侧"]);
  const source = value?.replace(/^q\./, "query.") ?? "";
  return (
    <div className="min-w-60 space-y-2 rounded-xl border border-ink/10 bg-zinc-900 p-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-auto text-xs font-medium text-zinc-400">{label}</span>
        {op === "value" ? (
          <select aria-label={label + "来源"} className="control max-w-full text-xs"
            value={Object.hasOwn(choices, source) ? source : ""}
            onChange={(e) => change(literal(e.target.value || "0"))}>
            <option value="">常量 / 自定义</option>
            {Object.entries(choices).map(([key, title]) =>
              <option key={key} value={key}>{title}</option>)}
          </select>
        ) : fn ? (
          <select className="control text-xs text-sky-300" aria-label="数学函数" value={op}
            onChange={(e) => {
              const next = wrap(e.target.value, args[0]!);
              change({ ...next, args: next.args.map((x, i) => args[i] ?? x) });
            }}>
            {Object.entries(functions).map(([key, [title]]) =>
              <option key={key} value={key}>{title} · {key}</option>)}
          </select>
        ) : operators[op] ? (
          <select className="control text-xs text-emerald-300" value={op} aria-label="运算符"
            onChange={(e) => change({ ...node, op: e.target.value })}>
            {Object.entries(operators).map(([key, title]) =>
              <option key={key} value={key}>{title} · {key}</option>)}
          </select>
        ) : <span className="chip text-emerald-300">{unary[op]}</span>}
        <label className="relative inline-flex items-center gap-1 text-xs text-emerald-300">
          <Plus size={14} /> 运算
          <select className="absolute inset-0 w-full cursor-pointer opacity-0" value=""
            aria-label={label + "添加运算"} onChange={(e) => change(wrap(e.target.value, node))}>
            <option disabled value="">基于当前值添加</option>
            <optgroup label="逻辑与计算">
              {Object.entries({ ...operators, ...unary }).map(([key, name]) =>
                <option key={key} value={key}>{name} · {key === "neg" ? "−" : key}</option>)}
            </optgroup>
            <optgroup label="数学函数">
              {Object.entries(functions).map(([key, [name]]) =>
                <option key={key} value={key}>{name} · {key}</option>)}
            </optgroup>
          </select>
        </label>
        {args.length > 0 && (
          <button type="button" className="action px-1 text-xs" title="去掉这层运算，只保留第一项"
            aria-label="去掉这层运算，只保留第一项" onClick={() => change(args[0]!)}>
            <Undo2 size={14}/>
          </button>
        )}
      </div>
      {op === "value" ? (
        <input aria-label={label + "值"} className="control w-full font-mono text-xs"
          spellCheck={false} value={value} onChange={(e) => change(literal(e.target.value))} />
      ) : (
        <div className="space-y-2 border-l-2 border-emerald-400/40 pl-2">
          {args.map((child, i) => (
            <Block key={i} choices={choices} label={labels[i]!} node={child}
              change={(n) => change({ op, args: args.map((a, j) => i === j ? n : a) })} />
          ))}
        </div>
      )}
    </div>
  );
}

type Props = {
  value: string | number;
  change: (text: string) => void;
  properties?: string[];
  states?: string[];
};
function Composer({ value, change, properties, states, close }: Props & { close: () => void }) {
  const original = String(value);
  const [parsed, setParsed] = useState(() => parseExpression(original || "0"));
  const [text, setText] = useState(original);
  const [code, setCode] = useState(!parsed);
  const options = Object.fromEntries((states ?? properties ?? []).map((name) =>
    ["query." + (states ? "block_state" : "property") + "('" + name + "')", name]));
  const choices = states ? options : { ...options, ...queries };
  const valid = parseExpression(text);
  const dirty = text !== original;
  useUnsavedDraft(dirty);
  function edit(tree: Expression, returned = parsed?.returned) {
    const body = formatExpression(tree);
    setParsed({ tree, returned: !!returned });
    setText(returned ? "return " + body + ";" : body);
    setCode(false);
  }
  function cancel() {
    if (!dirty || window.confirm("放弃本次 Molang 修改？")) close();
  }
  const samples = states
    ? Object.fromEntries(Object.keys(options).map((key) => [options[key]!, key + " == 1"]))
    : presets;
  return (
    <Panel title="Molang 可视化编辑器" layout="picker" onClose={cancel}>
      <div className="flex flex-wrap items-center gap-1 border-b border-ink/10 px-4 py-2">
        <button type="button" className="action" aria-pressed={!code} disabled={!valid && code}
          onClick={() => { if (valid) { setParsed(valid); setCode(false); } }}>
          <Braces size={15}/> 积木
        </button>
        <button type="button" className="action" aria-pressed={code} onClick={() => setCode(true)}>
          <Code2 size={15}/> 源码
        </button>
        <select className="control ml-auto max-w-full text-xs" aria-label="套用示例" value=""
          onChange={(e) => edit(parseExpression(e.target.value)!.tree)}>
          <option value="" disabled>{states ? "方块状态示例" : "套用示例"}</option>
          {Object.entries(samples).map(([name, sample]) =>
            <option key={name} value={sample}>{name}</option>)}
          <option value="0">从常量开始</option>
        </select>
      </div>
      <div className="min-h-0 flex-1 space-y-3 overflow-auto bg-zinc-950 p-4">
        {code || !parsed ? (
          <>
            <textarea className="control w-full font-mono" aria-label="Molang 源码" rows={8}
              spellCheck={false} value={text} onChange={(e) => setText(e.target.value)} />
            {!valid && <p className="text-xs text-amber-300">当前内容无法拆为积木。可继续编辑原文，应用源码时不会检查游戏语法。</p>}
          </>
        ) : (
          <>
            <p className="text-xs leading-relaxed text-zinc-400">选择输入来源，用「＋ 运算」添加比较、组合条件或数学函数。回退箭头会移除该层并保留第一项。</p>
            <Block label="结果" choices={choices} node={parsed.tree} change={(n) => edit(n)} />
            <label className="flex items-center gap-2 text-xs">
              <input type="checkbox" checked={parsed.returned} onChange={(e) => edit(parsed.tree, e.target.checked)} />
              以 return 语句输出
            </label>
            {!valid && dirty && <p role="alert" className="text-xs text-amber-300">请补全输入值，或切换到源码编辑复杂表达式。</p>}
          </>
        )}
        <p className="text-xs text-zinc-400">查询的可用范围取决于当前资源与游戏版本。</p>
      </div>
      <footer className="shrink-0 space-y-2 border-t border-ink/10 p-3">
        <pre className="max-h-24 overflow-auto whitespace-pre-wrap break-all rounded-lg bg-ink/5 p-3 text-xs text-emerald-300">{text || "尚未输入表达式"}</pre>
        <div className="flex justify-end gap-2">
          <button type="button" className="action mr-auto" disabled={!dirty} onClick={() => {
            const start = parseExpression(original || "0");
            setText(original); setParsed(start); setCode(!start);
          }}>还原</button>
          <button type="button" className="action" onClick={close}>取消</button>
          <button type="button" className="action primary" disabled={!dirty || !text.trim() || (!code && !valid)}
            onClick={() => { change(text); close(); }}>{code ? "应用源码" : "应用表达式"}</button>
        </div>
      </footer>
    </Panel>
  );
}

export function MolangButton(props: Props) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="action ghost-outline px-2 text-xs text-emerald-300"
        title="Molang 可视化编辑器" aria-label="Molang 可视化编辑器" onClick={() => setOpen(true)}>
        <FunctionSquare size={16}/> <span>积木</span>
      </button>
      {open && <Composer {...props} close={() => setOpen(false)} />}
    </>
  );
}
