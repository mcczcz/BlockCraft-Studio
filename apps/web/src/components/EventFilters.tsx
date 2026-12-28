import { type Row, isRow, rows, str } from "./blockLoot.js";
import { RowActions, without } from "./DefinitionControls.js";
import { NumberField } from "./DefinitionForm.js";

const tests: Record<string, [string, string | boolean | number]> = {
  is_daytime: ["白天", true], in_water: ["在水中", true], in_lava: ["在岩浆里", true],
  on_ground: ["在地面上", true], is_baby: ["幼体", true], is_sneaking: ["潜行", true],
  is_family: ["实体家族", "player"], has_tag: ["拥有标签", "active"],
  has_component: ["拥有组件", "minecraft:health"], is_biome: ["所在群系", "plains"],
  distance_to_nearest_player: ["最近玩家距离", 5],
};
const modes: Record<string, string> = { all_of: "全部满足", any_of: "任一满足", none_of: "全部不满足" };
const subjects: Record<string, string> = { self: "自身", other: "对方", target: "目标", parent: "父级", player: "玩家" };
export const initialFilter = { test: "is_daytime", subject: "self", value: true };
const groupKey = (filter: Row) => Object.keys(modes).find((k) => rows(filter[k]));
export function filterTitle(filter: unknown): string {
  if (!isRow(filter)) return "自定义过滤条件";
  const key = groupKey(filter);
  if (key) return modes[key] + " · " + (filter[key] as Row[]).length + " 项";
  const name = str(filter.test);
  const subject = str(filter.subject) || "self";
  return [subjects[subject] ?? subject, tests[name]?.[0] ?? name, str(filter.operator) || "==", String(filter.value ?? true)].join(" ");
}

export function EventFilters({ value, change }: { value: unknown; change: (next: Row) => void }) {
  const hint = <p className="text-xs text-zinc-400">保留原始过滤条件，可在事件的完整响应中编辑 JSON。</p>;
  if (!isRow(value)) return hint;
  const key = groupKey(value);
  if (key) {
    const list = value[key] as Row[];
    const set = (next: Row[]) => change({ ...value, [key]: next });
    return (
      <div className="min-w-52 space-y-2">
        <select className="control w-full" aria-label="条件组合" value={key}
          onChange={(e) => change({ ...without(value, key), [e.target.value]: list })}>
          {Object.entries(modes).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
        {list.map((item, index) => (
          <div className="space-y-2 border-l-2 border-amber-400/40 pl-2" key={index}>
            <div className="flex items-center justify-between">
              <span className="text-xs text-zinc-400">条件 {index + 1}</span>
              {list.length > 1 && <RowActions items={list} index={index} label="条件" change={set} />}
            </div>
            <EventFilters value={item} change={(next) => set(list.map((v, i) => i === index ? next : v))} />
          </div>
        ))}
        <button type="button" className="action text-xs" onClick={() => set([...list, initialFilter])}>＋ 条件</button>
      </div>
    );
  }
  const test = str(value.test);
  const subject = str(value.subject) || "self";
  const op = str(value.operator) || "==";
  const current = value.value ?? tests[test]?.[1];
  if (!test || !["boolean", "string", "number"].includes(typeof current)) return hint;
  const operators = typeof current === "number" ? ["==", "!=", "<", "<=", ">", ">="] : ["==", "!="];
  return (
    <div className="min-w-48 space-y-2">
      <div className="flex gap-1">
        <select className="control w-24" aria-label="判断对象" value={subject}
          onChange={(e) => change({ ...value, subject: e.target.value })}>
          {!Object.hasOwn(subjects, subject) && <option>{subject}</option>}
          {Object.entries(subjects).map(([name, label]) => <option key={name} value={name}>{label}</option>)}
        </select>
        <select className="control flex-1" aria-label="判断类型" value={test}
          onChange={(e) => {
            const name = e.target.value;
            change({ ...value, test: name, operator: name === "distance_to_nearest_player" ? "<" : "==", value: tests[name]![1] });
          }}>
          {!Object.hasOwn(tests, test) && <option>{test}</option>}
          {Object.entries(tests).map(([name, [label]]) => <option key={name} value={name}>{label}</option>)}
        </select>
      </div>
      <div className="flex items-end gap-1">
        <select className="control" aria-label="比较方式" value={op}
          onChange={(e) => change({ ...value, operator: e.target.value })}>
          {!operators.includes(op) && <option>{op}</option>}
          {operators.map((name) => <option key={name}>{name}</option>)}
        </select>
        {typeof current === "boolean" ? (
          <select className="control flex-1" aria-label="期望结果" value={String(current)}
            onChange={(e) => change({ ...value, value: e.target.value === "true" })}>
            <option value="true">是</option><option value="false">否</option>
          </select>
        ) : typeof current === "number" ? (
          <NumberField label="比较值" step="any" min={-Number.MAX_VALUE} value={current}
            onChange={(n) => change({ ...value, value: n })} />
        ) : (
          <input className="control flex-1" aria-label="比较值" value={str(current)}
            onChange={(e) => change({ ...value, value: e.target.value })} />
        )}
      </div>
      <button type="button" className="action text-xs" onClick={() => change({ all_of: [value, initialFilter] })}>
        ＋ 组合条件
      </button>
    </div>
  );
}
