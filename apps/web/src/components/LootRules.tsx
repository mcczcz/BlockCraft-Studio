import { ChevronDown } from "lucide-react";
import { ItemSelector } from "./ItemSelector.js";
import { JsonField } from "./ComponentOptions.js";
import { RowActions } from "./DefinitionControls.js";
import { Field, NumberField } from "./DefinitionForm.js";
import { Enchantments, LoreLines, ParameterFields } from "./LootParameters.js";
import { type Row, isRow, rows, str } from "./blockLoot.js";
import {
  conditionSpecs,
  difficulties,
  fieldLabels,
  functionSpecs,
  hiddenTradeFunctions,
  optionalFields,
  ruleLabel,
  rulePercentMax,
  ruleSummary,
} from "./lootModel.js";

export function RangeField({
  label,
  value,
  change,
  decimal = false,
  maxValue,
}: {
  label: string;
  value: unknown;
  change: (v: unknown) => void;
  decimal?: boolean;
  maxValue?: number;
}) {
  const range = isRow(value) && typeof value.min === "number" && typeof value.max === "number";
  if (!range && typeof value !== "number")
    return <ParameterFields label={label} value={value} change={change} />;
  const min = range ? Number(value.min) : Number(value);
  const max = range ? Number(value.max) : min;
  return (
    <div className="grid grid-cols-2 items-end gap-2 @sm:grid-cols-3">
      <Field label={label}>
        <select
          className="control"
          value={range ? "range" : "fixed"}
          onChange={(e) => change(e.target.value === "range" ? { min, max } : min)}
        >
          <option value="fixed">固定值</option>
          <option value="range">随机范围</option>
        </select>
      </Field>
      <NumberField
        label={range ? "最小值" : label + "数值"}
        value={min}
        step={decimal ? "any" : 1}
        max={maxValue}
        onChange={(n) => change(range ? { ...value, min: n, max: Math.max(n, max) } : n)}
      />
      {range && (
        <NumberField
          label="最大值"
          value={max}
          step={decimal ? "any" : 1}
          max={maxValue}
          min={min}
          onChange={(n) => change({ ...value, max: n })}
        />
      )}
    </div>
  );
}

function isEnchantEntry(item: unknown): item is Row | string {
  if (typeof item === "string") return true;
  if (!isRow(item)) return false;
  const level = item.level;
  return (
    level == null ||
    typeof level === "number" ||
    (Array.isArray(level) && level.length === 2 && level.every((n) => typeof n === "number"))
  );
}

export function Rules({
  row,
  change,
  field,
  trade = false,
  scope,
}: {
  row: Row;
  change: (next: Row) => void;
  field: "conditions" | "functions";
  trade?: boolean;
  /** 折叠状态的持久化键前缀，需要在同一页面内唯一 */
  scope?: string;
}) {
  const list = row[field] ?? [];
  const condition = field === "conditions";
  const label = condition ? "触发条件" : "物品效果";
  const key = condition ? "condition" : "function";
  const options = condition ? conditionSpecs : functionSpecs;
  const prefix = scope ?? field;
  if (!rows(list))
    return (
      <ParameterFields label={label} value={list} change={(v) => change({ ...row, [field]: v })} />
    );
  const set = (next: Row[]) => change({ ...row, [field]: next.length ? next : undefined });
  return (
    <div className="@container min-w-0 space-y-2" data-field={label} data-keywords={condition ? field : "函数 functions"}>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span>
          {label} · {list.length}
        </span>
        <select
          value=""
          className="control min-w-0 flex-1"
          aria-label={"添加" + label}
          onChange={(e) => {
            const id = e.target.value;
            set([...list, { [key]: id, ...options[id]![1] }]);
          }}
        >
          <option disabled value="">
            {condition ? "＋ 添加条件，如玩家击杀" : "＋ 添加效果，如数量、附魔"}
          </option>
          {Object.entries(options)
            .filter(([id]) => !trade || condition || !hiddenTradeFunctions.has(id))
            .map(([id, [name]]) => (
              <option key={id} value={id}>
                {name} · {id}
              </option>
            ))}
        </select>
      </div>
      {list.map((rule, i) => {
        const rawId = str(rule[key]);
        const id = rawId.replace(/^minecraft:/, "");
        const update = (next: Row) => set(list.map((entry, index) => (index === i ? next : entry)));
        const optional: Row = { ...optionalFields[id] };
        if (!condition && !trade) optional.conditions = [];
        const defaults = { ...options[id]?.[1], ...optional };
        const missing = Object.keys(defaults).filter((name) => !(name in rule));
        const removable = Object.keys(optional).filter((name) => name in rule);
        return (
          <details
            key={i}
            data-component={`${prefix}-${i}`}
            data-field={ruleLabel(field, id)}
            data-keywords={rawId}
            className="group/rule border-l-2 border-ink/10 pl-1"
          >
            <summary className="flex cursor-pointer list-none items-center gap-2 rounded-lg p-2 text-xs hover:bg-ink/4">
              <ChevronDown
                size={14}
                className="shrink-0 text-zinc-400 transition-transform group-open/rule:rotate-180"
              />
              <span className="min-w-0 flex-1 truncate" title={rawId}>
                <span className="font-medium text-zinc-200">{ruleLabel(field, id)}</span>
                <span className="text-zinc-400"> · {ruleSummary(rule, key)}</span>
              </span>
            </summary>
            <div className="space-y-2 border-t border-ink/8 p-2">
              <div className="flex justify-end">
                <RowActions items={list} index={i} label={label + (i + 1)} change={set} />
              </div>
              {Object.entries(rule).map(([k, v]) => {
                if (k === key) return null;
                const name =
                  id === "set_potion" && k === "id"
                    ? "药水 ID"
                    : id === "bool_property" && k === "value"
                      ? "属性值"
                      : (fieldLabels[k] ?? k);
                const patch = (value: unknown) => update({ ...rule, [k]: value });
                if (k === "conditions" && rows(v))
                  return (
                    <Rules
                      key={k}
                      field="conditions"
                      row={rule}
                      change={update}
                      trade={trade}
                      scope={`${prefix}-${i}-nested`}
                    />
                  );
                if (k === "lore" && Array.isArray(v) && v.every((line) => typeof line === "string"))
                  return <LoreLines key={k} lines={v} change={patch} />;
                if (k === "enchants" && Array.isArray(v) && v.every(isEnchantEntry))
                  return <Enchantments key={k} entries={v} book={false} change={patch} />;
                if (k === "enchantments" && id === "enchant_book_for_trading" && rows(v))
                  return <Enchantments key={k} entries={v} book change={patch} />;
                if (["count", "data", "levels", "damage", "values", "amplifier"].includes(k))
                  return (
                    <RangeField
                      key={k}
                      label={name}
                      value={v}
                      change={patch}
                      decimal={k === "damage" || id === "looting_enchant"}
                      maxValue={k === "damage" ? 1 : undefined}
                    />
                  );
                if (typeof v === "number") {
                  const rate =
                    k.endsWith("chance") ||
                    (id === "random_difficulty_chance" && difficulties.includes(k));
                  return (
                    <NumberField
                      key={k}
                      label={name + (rate ? "（%）" : "")}
                      step="any"
                      min={k === "value" ? -Number.MAX_SAFE_INTEGER : 0}
                      max={rate ? rulePercentMax(id, k) : undefined}
                      value={rate ? Number((v * 100).toFixed(8)) : v}
                      onChange={(n) => patch(rate ? n / 100 : n)}
                    />
                  );
                }
                if (typeof v === "boolean")
                  return (
                    <label key={k} className="flex gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={v}
                        onChange={(e) => patch(e.target.checked)}
                      />
                      {name}
                    </label>
                  );
                if (k === "item" && typeof v === "string")
                  return <ItemSelector key={k} label="匹配工具" list={trade ? "trade-items" : "drop-items"} value={v} change={patch} />;
                if (typeof v === "string")
                  return (
                    <Field key={k} label={name}>
                      <input
                        className="control"
                        value={v}
                        onChange={(e) => patch(e.target.value)}
                      />
                    </Field>
                  );
                return <ParameterFields key={k} label={name} value={v} change={patch} />;
              })}
              {(missing.length > 0 || removable.length > 0) && (
                <select
                  className="control w-full text-xs"
                  aria-label="调整参数"
                  value=""
                  onChange={(e) => {
                    const name = e.target.value;
                    update({ ...rule, [name]: name in rule ? undefined : defaults[name] });
                  }}
                >
                  <option value="" disabled>
                    添加或移除参数
                  </option>
                  {missing.map((name) => (
                    <option key={name} value={name}>
                      ＋ 添加{fieldLabels[name] ?? name}
                    </option>
                  ))}
                  {removable.map((name) => (
                    <option key={name} value={name}>
                      移除{fieldLabels[name] ?? name}
                    </option>
                  ))}
                </select>
              )}
              <details>
                <summary className="cursor-pointer text-xs text-zinc-400">
                  高级 · {label} JSON
                </summary>
                <JsonField
                  label={label}
                  value={rule}
                  change={(v) => {
                    if (isRow(v) && str(v[key])) update(v);
                  }}
                />
              </details>
            </div>
          </details>
        );
      })}
    </div>
  );
}
