import { type Row, isRow, rows, str } from "./blockLoot.js";

// 条件与函数的默认参数、中文标签。LootRules 渲染表单时读取这里，掉落预览换算概率时也读取这里，
// 两处共用一份定义，避免界面文案和概率计算各说各话。
export const conditionSpecs: Record<string, [string, Row]> = {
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
export const functionSpecs: Record<string, [string, Row]> = {
  set_count: ["设置数量", { count: 1 }],
  set_data: ["设置数据值", { data: 0 }],
  set_damage: ["设置耐久", { damage: 1 }],
  set_name: ["设置名称", { name: "" }],
  set_lore: ["物品描述", { lore: ["描述"] }],
  looting_enchant: ["抢夺加成", { count: { min: 0, max: 1 } }],
  enchant_randomly: ["随机附魔", { treasure: false }],
  enchant_with_levels: ["等级附魔", { levels: { min: 1, max: 10 }, treasure: false }],
  specific_enchants: ["指定附魔", { enchants: [{ id: "sharpness", level: 1 }] }],
  enchant_book_for_trading: [
    "交易附魔书",
    { base_cost: 2, base_random_cost: 5, per_level_cost: 3, per_level_random_cost: 10 },
  ],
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
export const hiddenTradeFunctions = new Set(["looting_enchant", "furnace_smelt", "enchant_random_gear"]);

export const fieldLabels: Record<string, string> = {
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
export const difficulties = ["peaceful", "easy", "normal", "hard"];
export const optionalFields: Record<string, Row> = {
  random_difficulty_chance: { peaceful: 0, easy: 0, normal: 0, hard: 0 },
  enchant_book_for_trading: { enchantments: [{ name: "sharpness", min: 1, max: 5 }] },
  set_count: { add: false },
  set_damage: { add: false },
  looting_enchant: { limit: 1 },
};

const bare = (value: unknown) => str(value).replace(/^minecraft:/, "");

export function ruleLabel(field: "conditions" | "functions", id: string) {
  const specs = field === "conditions" ? conditionSpecs : functionSpecs;
  return specs[bare(id)]?.[0] ?? bare(id);
}

export function rulePercentMax(id: string, name: string) {
  return bare(id) === "enchant_random_gear" && name === "chance" ? 200 : 100;
}

// 折叠标题里的一行参数摘要，让用户不展开也能确认这条规则在做什么。
export function ruleSummary(rule: Row, key: "condition" | "function") {
  const parts: string[] = [];
  for (const [name, value] of Object.entries(rule)) {
    if (name === key || name === "conditions") continue;
    const label = fieldLabels[name] ?? name;
    if (typeof value === "number") {
      const rate = name.endsWith("chance") || difficulties.includes(name);
      parts.push(`${label} ${rate ? percent(value, rulePercentMax(str(rule[key]), name)) + "%" : value}`);
    } else if (typeof value === "boolean") parts.push(`${label}${value ? "开" : "关"}`);
    else if (typeof value === "string" && value) parts.push(`${label} ${value}`);
    else if (isRow(value) && typeof value.min === "number" && typeof value.max === "number")
      parts.push(`${label} ${value.min}–${value.max}`);
    else if (Array.isArray(value)) parts.push(`${label} ×${value.length}`);
  }
  return parts.join(" · ") || "无额外参数";
}

export function percent(value: number, max = 100) {
  const scaled = value * 100;
  if (scaled >= max - 0.05) return String(max);
  if (scaled > 0 && scaled < 0.05) return "<0.1";
  return String(Number(scaled.toFixed(1)));
}

function span(value: unknown): [number, number] | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return [value, value];
  if (isRow(value) && typeof value.min === "number" && typeof value.max === "number")
    return [value.min, value.max];
  return undefined;
}

// 概率类条件可以换算成通过率；其余条件取决于游戏里的情境，只列出名称，不参与计算。
const chanceFields: Record<string, string[]> = {
  random_chance: ["chance"],
  random_chance_with_looting: ["chance"],
  random_difficulty_chance: ["default_chance"],
  random_regional_difficulty_chance: ["default_chance", "max_chance"],
};

export interface EntryOdds {
  type: string;
  name: string;
  weight: number;
  /** 单次抽取按权重被选中的概率 */
  share: number;
  /** 概率类条件全部通过的概率 */
  gate: number;
  /** 单次抽取真正掉落的概率 */
  chance: number;
  /** 每次触发平均掉落个数 */
  count: number;
  min: number;
  max: number;
  /** 取决于游戏情境、无法换算成概率的条件 */
  context: string[];
  /** 含无法识别的条件或数量，实际概率可能更低 */
  uncertain: boolean;
  /** 除数量以外生效的函数 */
  effects: string[];
  /** 一句话说明这个条目会做什么 */
  summary: string;
}

export function entryOdds(entry: Row, totalWeight: number): EntryOdds {
  const type = str(entry.type);
  const weight = Number(entry.weight ?? 1);
  const share = totalWeight > 0 && Number.isFinite(weight) ? weight / totalWeight : 0;
  const conditions = rows(entry.conditions) ? entry.conditions : [];
  const functions = rows(entry.functions) ? entry.functions : [];

  let gate = 1;
  let uncertain = false;
  const context: string[] = [];
  for (const rule of conditions) {
    const id = bare(rule.condition);
    const label = ruleLabel("conditions", id);
    const fields = chanceFields[id];
    const perDifficulty = difficulties.some((key) => typeof rule[key] === "number");
    const raw = fields
      ?.map((key) => rule[key])
      .find((value): value is number => typeof value === "number" && Number.isFinite(value));
    if (!fields || raw === undefined || perDifficulty) {
      // 已知的情境条件（如玩家击杀）不影响通过率；概率类条件缺字段，或根本不认识的
      // 条件，都可能降低实际概率，必须标为不确定。
      if (fields || !Object.hasOwn(conditionSpecs, id)) uncertain = true;
      context.push(label);
      continue;
    }
    gate *= Math.min(1, Math.max(0, raw));
  }

  let min = 1;
  let max = 1;
  const effects: string[] = [];
  for (const rule of functions) {
    const id = bare(rule.function);
    const label = ruleLabel("functions", id);
    if (id === "set_count") {
      const range = span(rule.count);
      if (range) [min, max] = range;
      else uncertain = true;
      continue;
    }
    if (!functionSpecs[id]) uncertain = true;
    effects.push(label);
  }

  const count = type === "empty" ? 0 : (min + max) / 2;
  const chance = share * gate;
  const countText = min === max ? `${min} 个` : `${min}–${max} 个`;
  const parts: string[] = [];
  if (type === "empty") parts.push("抽中时不掉落任何东西");
  else if (type === "loot_table") parts.push("抽中后按引用的战利品表再抽一次");
  else parts.push(`${gate < 1 ? percent(gate) + "% 概率" : ""}掉落 ${countText}`.trim());
  if (context.length) parts.push(`仅在${context.join("、")}时`);
  if (effects.length) parts.push(effects.join("、"));

  return {
    type,
    name: str(entry.name),
    weight,
    share,
    gate,
    chance,
    count,
    min,
    max,
    context,
    uncertain,
    effects,
    summary: parts.join("，"),
  };
}

export interface PoolOdds {
  rolls: number;
  rollsRange?: [number, number];
  entries: EntryOdds[];
  /** 单次抽取落空的概率 */
  miss: number;
  /** 每次触发这张表的期望掉落个数 */
  expected: number;
  uncertain: boolean;
}

export function poolOdds(pool: Row): PoolOdds {
  const entries = rows(pool.entries) ? pool.entries : [];
  const total = entries.reduce((sum, entry) => sum + Number(entry.weight ?? 1), 0);
  const list = entries.map((entry) => entryOdds(entry, total));
  const rollsRange = span(pool.rolls);
  const rolls = rollsRange ? (rollsRange[0] + rollsRange[1]) / 2 : 1;
  // 空掉落条目会被抽中但不产生物品，只计入落空，不计入命中。
  const hit = list.reduce((sum, entry) => sum + (entry.type === "empty" ? 0 : entry.chance), 0);
  return {
    rolls,
    rollsRange,
    entries: list,
    miss: Math.max(0, 1 - hit),
    expected: rolls * list.reduce((sum, entry) => sum + entry.chance * entry.count, 0),
    uncertain: !rollsRange || list.some((entry) => entry.uncertain),
  };
}
