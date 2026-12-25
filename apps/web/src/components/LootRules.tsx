import { JsonField } from "./ComponentOptions.js";
import { RowActions } from "./DefinitionControls.js";
import { Field, NumberField } from "./DefinitionForm.js";
import { type Row, isRow, rows, str } from "./blockLoot.js";
import { Enchantments, LoreLines, ParameterFields } from "./LootParameters.js";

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

const conditions: Record<string, [string, Row]> = {
  random_chance: ["随机概率", { chance: 0.5 }],
  random_chance_with_looting: ["抢夺概率", { chance: 0.1, looting_multiplier: 0.05 }],
  killed_by_player: ["玩家击杀", {}],
  killed_by_player_or_pets: ["玩家或宠物击杀", {}],
  killed_by_entity: ["指定实体击杀", { entity_type: "minecraft:skeleton" }],
  entity_killed: ["击杀指定实体", { entity_type: "minecraft:zombie" }],
  match_tool: ["匹配工具", { item: "minecraft:iron_pickaxe" }],
  has_variant: ["匹配变种", { value: 0 }],
  has_mark_variant: ["匹配标记变种", { value: 0 }],
  random_difficulty_chance: ["难度概率", { default_chance: 0.5 }],
  random_regional_difficulty_chance: ["区域难度概率", { max_chance: 0.5 }],
  entity_properties: ["实体属性", { entity: "this", properties: { on_fire: true } }],
  biome_has_tag: ["群系标签", { tag: "forest", operator: "==" }],
  bool_property: ["布尔属性", { domain: "", value: true }],
  damaged_by_entity: ["指定实体造成伤害", { entity_type: "minecraft:player" }],
  passenger_of_entity: ["骑乘指定实体", { entity_type: "minecraft:horse" }],
  is_baby: ["幼年实体", {}],
};
const functions: Record<string, [string, Row]> = {
  set_count: ["设置数量", { count: 1 }],
  set_data: ["设置数据值", { data: 0 }],
  set_damage: ["设置耐久", { damage: 1 }],
  set_name: ["设置名称", { name: "" }],
  set_lore: ["物品描述", { lore: ["描述"] }],
  looting_enchant: ["抢夺加成", { count: { min: 0, max: 1 } }],
  enchant_randomly: ["随机附魔", { treasure: false }],
  enchant_with_levels: ["等级附魔", { levels: { min: 1, max: 10 }, treasure: false }],
  specific_enchants: ["指定附魔", { enchants: [{ id: "sharpness", level: 1 }] }],
  enchant_book_for_trading: ["交易附魔书", { base_cost: 2, base_random_cost: 5, per_level_cost: 3, per_level_random_cost: 10 }],
  enchant_random_gear: ["随机装备附魔", { chance: 0.25 }],
  set_potion: ["设置药水", { id: "healing" }],
  exploration_map: ["探险地图", { destination: "monument" }],
  random_aux_value: ["随机数据值", { values: { min: 0, max: 5 } }],
  random_dye: ["随机染色", {}],
  set_stew_effect: ["炖菜效果", { effects: [{ id: 0 }] }],
  set_ominous_bottle_amplifier: ["不祥之瓶等级", { amplifier: { min: 0, max: 1 } }],
  set_banner_details: ["旗帜类型", { type: 1 }],
  set_armor_trim: ["盔甲纹饰", { material: "copper", pattern: "bolt" }],
  set_data_from_color_index: ["按颜色设置数据值", {}],
  furnace_smelt: ["熔炼", {}],
  explosion_decay: ["爆炸衰减", {}],
};
const fieldLabels: Record<string, string> = {
  conditions: "函数触发条件",
  chance: "触发概率",
  default_chance: "默认概率",
  max_chance: "最大概率",
  looting_multiplier: "抢夺倍率",
  value: "变种值",
  entity_type: "实体 ID",
  item: "工具 ID",
  name: "名称",
  treasure: "允许宝藏附魔",
  count: "掉落数量",
  data: "数据值",
  levels: "附魔等级",
  damage: "耐久比例",
  enchants: "指定附魔",
  enchantments: "附魔列表",
  lore: "物品描述",
  peaceful: "和平难度概率",
  easy: "简单难度概率",
  normal: "普通难度概率",
  hard: "困难难度概率",
  tag: "标签",
  operator: "比较方式",
  properties: "属性",
  entity: "目标实体",
  domain: "属性 ID",
  add: "与原值相加",
  limit: "数量上限",
  values: "数据值",
  amplifier: "效果等级",
  effects: "效果列表",
  destination: "目的地",
  type: "类型",
  material: "材质",
  pattern: "图案",
  base_cost: "基础价格",
  base_random_cost: "基础随机价格",
  per_level_cost: "每级价格",
  per_level_random_cost: "每级随机价格",
};
const difficulties = ["peaceful", "easy", "normal", "hard"];
const optionalFields: Record<string, Row> = {
  random_difficulty_chance: { peaceful: 0, easy: 0, normal: 0, hard: 0 },
  enchant_book_for_trading: { enchantments: [{ name: "sharpness", min: 1, max: 5 }] },
  set_count: { add: false },
  set_damage: { add: false },
  looting_enchant: { limit: 1 },
};

function isEnchantEntry(item: unknown): item is Row | string {
  if (typeof item === "string") return true;
  if (!isRow(item)) return false;
  const level = item.level;
  return level == null || typeof level === "number" ||
    (Array.isArray(level) && level.length === 2 && level.every((n) => typeof n === "number"));
}

export function Rules({
  row,
  change,
  field,
  trade = false,
}: { row: Row; change: (next: Row) => void; field: "conditions" | "functions"; trade?: boolean }) {
  const list = row[field] ?? [];
  const condition = field === "conditions";
  const label = condition ? "条件" : "函数";
  const key = condition ? "condition" : "function";
  const options = condition ? conditions : functions;
  if (!rows(list))
    return <ParameterFields label={label} value={list} change={(v) => change({ ...row, [field]: v })} />;
  const set = (next: Row[]) => change({ ...row, [field]: next.length ? next : undefined });
  return (
    <div className="@container min-w-0 space-y-2">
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
            ＋ 添加{label}
          </option>
          {Object.entries(options).map(([id, [name]]) => (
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
          <div key={i} className="space-y-2 rounded-lg border border-ink/10 p-2">
            <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
              <span className="break-all">
                {options[id]?.[0] ?? label} · {rawId}
              </span>
              <RowActions items={list} index={i} label={label + (i + 1)} change={set} />
            </div>
            {Object.entries(rule).map(([k, v]) => {
              if (k === key) return null;
              const name = id === "set_potion" && k === "id" ? "药水 ID" :
                id === "bool_property" && k === "value" ? "属性值" : fieldLabels[k] ?? k;
              const patch = (value: unknown) => update({ ...rule, [k]: value });
              if (k === "conditions" && rows(v))
                return <Rules key={k} field="conditions" row={rule} change={update} trade={trade} />;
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
                const percent = k.endsWith("chance") || (id === "random_difficulty_chance" && difficulties.includes(k));
                return (
                  <NumberField
                    key={k}
                    label={name + (percent ? "（%）" : "")}
                    step="any"
                    min={k === "value" ? -Number.MAX_SAFE_INTEGER : 0}
                    max={percent ? 100 : undefined}
                    value={percent ? Number((v * 100).toFixed(8)) : v}
                    onChange={(n) => patch(percent ? n / 100 : n)}
                  />
                );
              }
              if (typeof v === "boolean")
                return (
                  <label key={k} className="flex gap-2 text-sm">
                    <input type="checkbox" checked={v} onChange={(e) => patch(e.target.checked)} />
                    {name}
                  </label>
                );
              if (typeof v === "string")
                return (
                  <Field key={k} label={name}>
                    <input
                      className="control"
                      list={k === "item" ? (trade ? "trade-items" : "drop-items") : undefined}
                      value={v}
                      onChange={(e) => patch(e.target.value)}
                    />
                  </Field>
                );
              return <ParameterFields key={k} label={name} value={v} change={patch} />;
            })}
            {(missing.length > 0 || removable.length > 0) && (
              <select className="control w-full text-xs" aria-label="调整参数" value=""
                onChange={(e) => {
                  const name = e.target.value;
                  update({ ...rule, [name]: name in rule ? undefined : defaults[name] });
                }}>
                <option value="" disabled>添加或移除参数</option>
                {missing.map((name) => (
                  <option key={name} value={name}>＋ 添加{fieldLabels[name] ?? name}</option>
                ))}
                {removable.map((name) => (
                  <option key={name} value={name}>移除{fieldLabels[name] ?? name}</option>
                ))}
              </select>
            )}
            <details>
              <summary className="cursor-pointer text-xs text-zinc-400">高级 · {label} JSON</summary>
              <JsonField
                label={label}
                value={rule}
                change={(v) => {
                  if (isRow(v) && str(v[key])) update(v);
                }}
              />
            </details>
          </div>
        );
      })}
    </div>
  );
}
