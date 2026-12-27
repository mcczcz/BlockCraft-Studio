import { Plus, Trash2 } from "lucide-react";
import { JsonField } from "./ComponentOptions.js";
import { Field } from "./DefinitionForm.js";
import { ParameterFields } from "./LootParameters.js";
import { type Row, isRow, rows, str } from "./blockLoot.js";

const groups = { all_of: "全部满足", any_of: "任一满足", none_of: "全部不满足" };
const tests: Record<string, [string, string | number | boolean]> = {
  is_mark_variant: ["标记变种", 0],
  is_variant: ["变种", 0],
  in_overworld: ["在主世界", true],
  in_nether: ["在下界", true],
  in_end: ["在末地", true],
  is_baby: ["幼年", true],
  is_family: ["实体族", "villager"],
  has_tag: ["拥有标签", ""],
  has_biome_tag: ["群系标签", "forest"],
};
const initial = { test: "is_mark_variant", subject: "self", operator: "=", value: 0 };

function FilterNode({ filter, change, remove }: {
  filter: Row;
  change: (next: Row) => void;
  remove: () => void;
}) {
  const group = Object.keys(groups).find((key) => rows(filter[key]));
  const children = group ? filter[group] : undefined;
  const test = str(filter.test);
  const subject = str(filter.subject) || "self";
  const operator = str(filter.operator) || "=";
  const value = filter.value;
  const setValue = (value: unknown) => change({ ...filter, value });
  const removeCurrent = () => {
    if (!group) return remove();
    const next = { ...filter };
    delete next[group];
    if (Object.keys(next).length) change(next);
    else remove();
  };
  const add = (entry: Row) => {
    if (group && rows(children)) change({ ...filter, [group]: [...children, entry] });
    else change({ all_of: [filter, entry] });
  };
  return (
    <div className="@container min-w-0 space-y-2 rounded-lg border border-ink/10 p-2">
      <div className="flex items-center gap-2">
        {group ? (
          <select aria-label="条件组合方式" className="control min-w-0 flex-1" value={group}
            onChange={(e) => {
              const next = { ...filter };
              delete next[group];
              change({ ...next, [e.target.value]: children });
            }}>
            {Object.entries(groups).map(([id, name]) => (
              <option key={id} value={id} disabled={id !== group && id in filter}>{name}</option>
            ))}
          </select>
        ) : (
          <select aria-label="过滤类型" className="control min-w-0 flex-1"
            value={Object.hasOwn(tests, test) ? test : ""}
            onChange={(e) => {
              const id = e.target.value;
              change({ ...filter, test: id, value: tests[id]?.[1] ?? value });
            }}>
            {Object.entries(tests).map(([id, [name]]) => (
              <option key={id} value={id}>{name} · {id}</option>
            ))}
            <option value="">自定义条件</option>
          </select>
        )}
        <button className="action danger px-2" type="button" aria-label={group ? "删除条件组" : "删除过滤条件"}
          onClick={removeCurrent}><Trash2 size={15} /></button>
      </div>
      {group && rows(children) ? children.map((child, index) => (
        <FilterNode key={index} filter={child}
          change={(next) => change({ ...filter, [group]: children.map((item, i) => i === index ? next : item) })}
          remove={() => children.length === 1 ? removeCurrent()
            : change({ ...filter, [group]: children.filter((_, i) => i !== index) })} />
      )) : !Object.hasOwn(tests, test) ? (
        <ParameterFields label="自定义条件" value={filter} change={(next) => { if (isRow(next)) change(next); }} />
      ) : (
        <div className="grid gap-2 @xs:grid-cols-2">
          <Field label="检测对象">
            <select className="control w-full" value={subject}
              onChange={(e) => change({ ...filter, subject: e.target.value })}>
              {!["self", "other", "player"].includes(subject) && <option>{subject}</option>}
              <option value="self">自身</option>
              <option value="other">对方</option>
              <option value="player">玩家</option>
            </select>
          </Field>
          <Field label="比较方式">
            <select className="control w-full" value={operator}
              onChange={(e) => change({ ...filter, operator: e.target.value })}>
              {Array.from(new Set(["=", "!=", "<", "<=", ">", ">=", operator])).map((op) => (
                <option key={op}>{op}</option>
              ))}
            </select>
          </Field>
          <div className="@xs:col-span-2">
            <ParameterFields label="比较值" value={value ?? tests[test]![1]} change={setValue} />
          </div>
        </div>
      )}
      <div className="flex flex-wrap gap-1">
        <button type="button" className="action text-xs text-emerald-300" onClick={() => add(initial)}>
          <Plus size={13} />添加条件
        </button>
        <button type="button" className="action text-xs" onClick={() => add({ any_of: [initial] })}>
          <Plus size={13} />添加条件组
        </button>
      </div>
    </div>
  );
}

export function TradeFilters({ value, change }: { value: unknown; change: (next: unknown) => void }) {
  return (
    <div className="space-y-2">
      {value == null || (isRow(value) && !Object.keys(value).length) ? (
        <button className="action text-emerald-300" type="button" onClick={() => change(initial)}>
          <Plus size={14} />添加过滤条件
        </button>
      ) : isRow(value) ? (
        <>
          <h4 className="text-sm">过滤条件</h4>
          <FilterNode filter={value} change={change} remove={() => change(undefined)} />
        </>
      ) : (
        <ParameterFields label="过滤条件" value={value} change={change} />
      )}
      <details>
        <summary className="cursor-pointer text-xs text-zinc-400">高级 · 过滤条件 JSON</summary>
        <JsonField label="过滤条件" value={value ?? {}} change={change} />
      </details>
    </div>
  );
}
