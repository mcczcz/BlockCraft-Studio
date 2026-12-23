export const hoverColors: Record<string, string> = {
  black: "#000000",
  dark_blue: "#0000aa",
  dark_green: "#00aa00",
  dark_aqua: "#00aaaa",
  dark_red: "#aa0000",
  dark_purple: "#aa00aa",
  gold: "#ffaa00",
  gray: "#aaaaaa",
  dark_gray: "#555555",
  blue: "#5555ff",
  green: "#55ff55",
  aqua: "#55ffff",
  red: "#ff5555",
  light_purple: "#ff55ff",
  yellow: "#ffff55",
  white: "#ffffff",
  minecoin_gold: "#ddd605",
  material_quartz: "#e3d4d1",
  material_iron: "#cecaca",
  material_netherite: "#443a3b",
  material_redstone: "#971607",
  material_copper: "#b4684d",
  material_gold: "#deb12d",
  material_emerald: "#47a036",
  material_diamond: "#2cbaa8",
  material_lapis: "#21497b",
  material_amethyst: "#9a5cc6",
  material_resin: "#eb7114",
};
export const particles = [
  "none",
  "bubble",
  "bubblemanual",
  "crit",
  "blockforcefield",
  "smoke",
  "explode",
  "evaporation",
  "flame",
  "candleflame",
  "lava",
  "largesmoke",
  "reddust",
  "risingborderdust",
  "iconcrack",
  "snowballpoof",
  "largeexplode",
  "hugeexplosion",
  "breezewindexplosion",
  "mobflame",
  "heart",
  "terrain",
  "townaura",
  "portal",
  "watersplash",
  "watersplashmanual",
  "waterwake",
  "dripwater",
  "driplava",
  "driphoney",
  "stalactitedripwater",
  "stalactitedriplava",
  "fallingdust",
  "mobspell",
  "mobspellambient",
  "mobspellinstantaneous",
  "ink",
  "slime",
  "rainsplash",
  "villagerangry",
  "villagerhappy",
  "enchantingtable",
  "trackingemitter",
  "note",
  "witchspell",
  "carrotboost",
  "mobappearance",
  "endrod",
  "dragonbreath",
  "spit",
  "totem",
  "food",
  "fireworksstarter",
  "fireworks",
  "fireworksoverlay",
  "balloongas",
  "coloredflame",
  "sparkler",
  "conduit",
  "bubblecolumnup",
  "bubblecolumndown",
  "sneeze",
  "shulkerbullet",
  "bleach",
  "dragondestroyblock",
  "myceliumdust",
  "fallingborderdust",
  "campfiresmoke",
  "campfiresmoketall",
  "dragonbreathfire",
  "dragonbreathtrail",
  "soul",
  "obsidiantear",
  "portalreverse",
  "snowflake",
  "wax",
  "electricspark",
  "shriek",
  "sculksoul",
  "sonicexplosion",
  "dustplume",
  "whitesmoke",
  "vaultconnection",
  "windexplosion",
  "wolfarmorcrack",
  "creakingcrumble",
  "paleoakleaves",
  "eyeblossomopen",
  "eyeblossomclose",
  "blueflame",
  "greenflame",
  "pausemobgrowth",
  "resetmobgrowth",
  "sulfurcube",
  "orangepoplarleaves",
  "redpoplarleaves",
  "yellowpoplarleaves",
  "iceballbreak",
];

export type ComponentCategory =
  | "basic"
  | "combat"
  | "food"
  | "equipment"
  | "visual"
  | "behavior"
  | "storage";

export const COMPONENT_CATEGORY_LABELS: Record<ComponentCategory, string> = {
  basic: "基础属性",
  combat: "战斗伤害",
  food: "食物消耗",
  equipment: "穿戴与工具",
  visual: "外观特效",
  behavior: "交互行为",
  storage: "收纳与重量",
};

export interface ComponentFieldOption {
  value: string;
  label: string;
  description?: string;
}

export interface ComponentFieldSpec {
  /** Property key inside an object component, or "$value" for primitive components. */
  key: string;
  label: string;
  description: string;
  type:
    | "integer"
    | "number"
    | "boolean"
    | "string"
    | "enum"
    | "rules"
    | "color"
    | "textColor"
    | "range"
    | "conditions"
    | "item"
    | "icons"
    | "block"
    | "entity"
    | "interaction";
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  placeholder?: string;
  options?: ComponentFieldOption[];
  fallback?: boolean | string;
}

export interface BedrockComponentSpec {
  id: string;
  label: string;
  category: ComponentCategory;
  /** Plain Chinese explanation for non-technical creators and game designers. */
  summary: string;
  valueMode: "primitive" | "object";
  defaultValue: unknown;
  fields: ComponentFieldSpec[];
}

function field(
  key: string,
  label: string,
  type: ComponentFieldSpec["type"],
  description: string,
  max?: number,
): ComponentFieldSpec {
  return {
    key,
    label,
    type,
    description,
    ...(type === "integer" || type === "number" ? { min: 0, max } : {}),
  };
}
const swing = field("do_swing_animation", "挥手动画", "boolean", "投掷时播放挥手动作。");
const reachFields: ComponentFieldSpec[] = [
  field("reach", "攻击距离（格）", "range", "沿视线检测目标的最小和最大距离。"),
  field("creative_reach", "创造模式距离（格）", "range", "留空时沿用普通攻击距离。"),
  field("hitbox_margin", "命中宽容度", "number", "扩大射线与目标碰撞箱的检测范围。"),
];
const reachDefaults = {
  reach: { min: 2, max: 4.5 },
  creative_reach: { min: 2, max: 7.5 },
  hitbox_margin: 0.25,
};

export const ITEM_COMPONENT_CATALOG: readonly BedrockComponentSpec[] = [
  {
    id: "minecraft:kinetic_weapon",
    label: "动能武器",
    category: "combat",
    valueMode: "object",
    summary: "长按使用时根据相对速度造成伤害。搭配使用时长，可分别设置伤害、击退和击落骑手的条件。",
    defaultValue: {
      ...reachDefaults,
      delay: 15,
      damage_multiplier: 0.7,
      damage_modifier: 0,
      damage_conditions: { max_duration: 300, min_relative_speed: 4.6 },
      knockback_conditions: { max_duration: 200, min_speed: 5.1 },
      dismount_conditions: { max_duration: 100, min_speed: 14 },
    },
    fields: [
      ...reachFields,
      field("delay", "生效延迟（刻）", "integer", "开始使用后等待的游戏刻数。", 32767),
      field("damage_multiplier", "伤害倍率", "number", "乘以沿视线方向的相对速度。"),
      {
        ...field("damage_modifier", "伤害修正", "number", "乘算后增加或减少的伤害。"),
        min: undefined,
      },
      field("damage_conditions", "伤害条件", "conditions", "设置伤害的持续时间与速度门槛。"),
      field("knockback_conditions", "击退条件", "conditions", "设置击退的持续时间与速度门槛。"),
      field("dismount_conditions", "击落骑手条件", "conditions", "设置让目标离开坐骑的条件。"),
    ],
  },
  {
    id: "minecraft:piercing_weapon",
    label: "穿刺武器",
    category: "combat",
    valueMode: "object",
    summary: "普通攻击命中视线范围内的多个目标，可分别设置生存与创造模式的距离。",
    defaultValue: reachDefaults,
    fields: reachFields,
  },
  {
    id: "minecraft:swing_duration",
    label: "挥动时长",
    category: "combat",
    valueMode: "object",
    summary: "控制挖掘和攻击的挥动动画时长，可与攻击冷却设为相同数值。",
    defaultValue: { value: 0.3 },
    fields: [field("value", "挥动时长（秒）", "number", "一次挥动动画持续的时间。")],
  },
  {
    id: "minecraft:swing_sounds",
    label: "攻击音效",
    category: "combat",
    valueMode: "object",
    summary: "为命中、挥空和暴击分别指定音效事件，留空沿用游戏默认音效。",
    defaultValue: {
      attack_hit: "item.wooden_spear.attack_hit",
      attack_miss: "item.wooden_spear.attack_miss",
    },
    fields: [
      field("attack_hit", "命中音效", "string", "攻击造成伤害时播放。"),
      field("attack_miss", "挥空音效", "string", "未造成伤害时播放。"),
      field("attack_critical_hit", "暴击音效", "string", "造成暴击时播放。"),
    ],
  },
  {
    id: "minecraft:damage_absorption",
    label: "护甲吸收伤害",
    category: "equipment",
    valueMode: "object",
    summary: "装备到护甲槽后，消耗耐久替穿戴者吸收指定来源的伤害。需要耐久度组件。",
    defaultValue: { absorbable_causes: ["entity_attack", "projectile"] },
    fields: [field("absorbable_causes", "伤害来源", "rules", "至少选择一种可吸收的伤害来源。")],
  },
  {
    id: "minecraft:durability_sensor",
    label: "耐久度感应",
    category: "equipment",
    valueMode: "object",
    summary: "耐久降低到指定值时触发粒子或音效。需要耐久度组件。",
    defaultValue: { durability_thresholds: [{ durability: 10, particle_type: "smoke" }] },
    fields: [
      field("durability_thresholds", "耐久阈值", "rules", "分别设置剩余耐久、粒子和音效事件。"),
    ],
  },
  {
    id: "minecraft:dyeable",
    label: "可染色",
    category: "visual",
    valueMode: "object",
    summary: "允许玩家使用染料为物品上色，设定未染色时的基础颜色。",
    defaultValue: { default_color: [255, 255, 255] },
    fields: [field("default_color", "默认颜色", "color", "支持 RGB 数组与十六进制颜色。")],
  },
  {
    id: "minecraft:hover_text_color",
    label: "悬停名称颜色",
    category: "visual",
    valueMode: "primitive",
    summary: "设置鼠标悬停时的物品名称颜色，使用游戏颜色名称。",
    defaultValue: "gold",
    fields: [field("$value", "文字颜色", "textColor", "选择颜色或输入游戏颜色名称。")],
  },
  {
    id: "minecraft:fire_resistant",
    label: "掉落物防火",
    category: "behavior",
    valueMode: "object",
    summary: "保护掉落在火焰或熔岩中的物品。",
    defaultValue: { value: true },
    fields: [field("value", "免疫燃烧", "boolean", "防止掉落物被烧毁。")],
  },
  {
    id: "minecraft:compostable",
    label: "可堆肥",
    category: "food",
    valueMode: "object",
    summary: "允许投入堆肥桶并按概率增加一层堆肥。",
    defaultValue: { composting_chance: 65 },
    fields: [
      {
        ...field("composting_chance", "成功率（%）", "integer", "每次投入增加一层的概率。", 100),
        min: 1,
      },
    ],
  },
  {
    id: "minecraft:stacked_by_data",
    label: "按附加值堆叠",
    category: "basic",
    valueMode: "primitive",
    summary: "控制附加数据值不同的同种物品能否堆叠。",
    defaultValue: true,
    fields: [field("$value", "按附加值区分", "boolean", "启用后区分不同的附加数据值。")],
  },
  {
    id: "minecraft:storage_item",
    label: "收纳容器",
    category: "storage",
    valueMode: "object",
    summary: "在物品内部保存其他物品。搭配收纳袋交互组件，建议最大堆叠数设为 1。",
    defaultValue: { max_slots: 64, allow_nested_storage_items: true },
    fields: [
      { ...field("max_slots", "容器格数", "integer", "最多可存放的物品组数。", 64), min: 1 },
      {
        ...field("allow_nested_storage_items", "允许嵌套容器", "boolean", "允许放入其他收纳物品。"),
        fallback: true,
      },
      field("allowed_items", "允许放入", "rules", "留空时允许所有未禁用的物品。"),
      field("banned_items", "禁止放入", "rules", "可按物品 ID 或标签限制内容。"),
    ],
  },
  {
    id: "minecraft:bundle_interaction",
    label: "收纳袋交互",
    category: "storage",
    valueMode: "object",
    summary: "启用收纳袋的取放操作和内容提示。需要收纳容器组件。",
    defaultValue: { num_viewable_slots: 12 },
    fields: [
      {
        ...field("num_viewable_slots", "可见格数", "integer", "提示框里最多显示的格数。", 64),
        min: 1,
      },
    ],
  },
  {
    id: "minecraft:storage_weight_limit",
    label: "收纳重量上限",
    category: "storage",
    valueMode: "object",
    summary: "限制收纳容器中所有物品的总重量。",
    defaultValue: { max_weight_limit: 64 },
    fields: [
      field("max_weight_limit", "总重量上限", "integer", "容器可承载的总重量，最大为 64。", 64),
    ],
  },
  {
    id: "minecraft:storage_weight_modifier",
    label: "物品收纳重量",
    category: "storage",
    valueMode: "object",
    summary: "设定本物品放入其他容器时占用的重量。",
    defaultValue: { weight_in_storage_item: 4 },
    fields: [field("weight_in_storage_item", "单件重量", "integer", "设为 0 时禁止放入其他容器。")],
  },
  {
    id: "minecraft:digger",
    label: "挖掘工具",
    category: "equipment",
    valueMode: "object",
    summary: "为方块或方块标签设置挖掘速度。数值越大，破坏越快。",
    defaultValue: {
      use_efficiency: true,
      destroy_speeds: [{ block: "minecraft:stone", speed: 8 }],
    },
    fields: [
      field("use_efficiency", "效率附魔生效", "boolean", "允许效率附魔提高挖掘速度。"),
      field("destroy_speeds", "挖掘目标", "rules", "每项设置一种方块或标签的速度。"),
    ],
  },
  {
    id: "minecraft:repairable",
    label: "材料修复",
    category: "equipment",
    valueMode: "object",
    summary: "配置铁砧修复材料和耐久恢复量，需要同时设置耐久度。",
    defaultValue: { repair_items: [{ items: ["minecraft:iron_ingot"], repair_amount: 100 }] },
    fields: [field("repair_items", "修复材料", "rules", "同一行的材料共用恢复量。")],
  },
  {
    id: "minecraft:projectile",
    label: "弹射物",
    category: "combat",
    valueMode: "object",
    summary: "作为弹药发射或与投掷组件组合，指定生成的弹射物实体。",
    defaultValue: { projectile_entity: "minecraft:arrow", minimum_critical_power: 1 },
    fields: [
      field("projectile_entity", "弹射物实体", "entity", "需使用具有弹射物行为的实体。"),
      {
        ...field(
          "minimum_critical_power",
          "暴击所需力度",
          "number",
          "达到该力度时允许暴击，负值禁用暴击。",
        ),
        min: undefined,
      },
    ],
  },
  {
    id: "minecraft:shooter",
    label: "远程发射器",
    category: "combat",
    valueMode: "object",
    summary: "为弓弩选择弹药，搭配使用时长和带弹射物组件的弹药。",
    defaultValue: {
      ammunition: [
        {
          item: "minecraft:arrow",
          search_inventory: true,
          use_in_creative: true,
          use_offhand: true,
        },
      ],
      max_draw_duration: 1,
      scale_power_by_draw_duration: true,
      charge_on_draw: false,
    },
    fields: [
      field("ammunition", "可用弹药", "rules", "按顺序查找弹药。"),
      field("max_draw_duration", "最大蓄力时间（秒）", "number", "达到最大力度需要的时间。"),
      field("scale_power_by_draw_duration", "蓄力增加力度", "boolean", "按拉弓时长计算力度。"),
      field("charge_on_draw", "拉弓时装填", "boolean", "拉弓时装填弹药。"),
    ],
  },
  {
    id: "minecraft:throwable",
    label: "可投掷",
    category: "combat",
    valueMode: "object",
    summary: "设置投掷力度和蓄力时间，需要同时添加弹射物组件。",
    defaultValue: {
      do_swing_animation: true,
      launch_power_scale: 1,
      max_draw_duration: 0,
      max_launch_power: 1,
      min_draw_duration: 0,
      scale_power_by_draw_duration: false,
    },
    fields: [
      swing,
      field("launch_power_scale", "力度增长倍率", "number", "控制蓄力时投掷力度增长的速度。"),
      field("max_launch_power", "最大力度", "number", "蓄力后的力度上限。"),
      field("min_draw_duration", "最短蓄力（秒）", "number", "允许投掷前的等待时间。"),
      field("max_draw_duration", "最长蓄力（秒）", "number", "蓄满所需时间。"),
      field("scale_power_by_draw_duration", "蓄力增加力度", "boolean", "根据蓄力时长调整力度。"),
    ],
  },
  {
    id: "minecraft:entity_placer",
    label: "实体放置",
    category: "behavior",
    valueMode: "object",
    summary: "使用物品生成实体，可限制允许使用和发射器放置的方块。",
    defaultValue: { entity: "minecraft:pig" },
    fields: [
      field("entity", "生成实体", "entity", "选择实体或填写实体 ID。"),
      field("use_on", "使用目标", "rules", "留空不限制。"),
      field("dispense_on", "发射器目标", "rules", "留空不限制。"),
    ],
  },
  {
    id: "minecraft:block_placer",
    label: "方块放置",
    category: "behavior",
    valueMode: "object",
    summary: "使用物品放置指定方块，可限制放置表面。",
    defaultValue: { block: "minecraft:stone" },
    fields: [
      field("block", "放置方块", "block", "选择原版或项目方块。"),
      field("aligned_placement", "连续对齐放置", "boolean", "按住交互键时沿同一方向放置。"),
      field(
        "replace_block_item",
        "替换方块物品",
        "boolean",
        "用此物品代替同标识符方块的默认物品。",
      ),
      field("use_on", "使用目标", "rules", "留空不限制。"),
    ],
  },
  {
    id: "minecraft:seed",
    label: "种子",
    category: "behavior",
    valueMode: "object",
    summary: "使用种子种下指定作物。未指定种植方块时，按默认耕地规则判断。",
    defaultValue: { crop_result: "minecraft:wheat" },
    fields: [
      field("crop_result", "作物方块", "block", "种下后生成的方块 ID。"),
      field("plant_at", "种植方块", "rules", "允许种植或附着的方块 ID，可添加多个。"),
    ],
  },
  {
    id: "minecraft:tags",
    label: "物品标签",
    category: "basic",
    valueMode: "object",
    summary: "给物品添加标签，方便按类别匹配材料。",
    defaultValue: { tags: ["myteam:material"] },
    fields: [field("tags", "标签", "rules", "填写带命名空间的标签。")],
  },
  {
    id: "minecraft:record",
    label: "音乐唱片",
    category: "behavior",
    valueMode: "object",
    summary: "在唱片机中播放已经注册的音乐事件。",
    defaultValue: { sound_event: "record.cat", duration: 185, comparator_signal: 2 },
    fields: [
      field("sound_event", "音效事件", "string", "填写音效事件名称，例如 record.cat。"),
      field("duration", "时长（秒）", "number", "音轨播放时间。"),
      field("comparator_signal", "比较器信号", "integer", "红石信号强度，范围 0–15。", 15),
    ],
  },
  {
    id: "minecraft:interact_button",
    label: "移动端交互按钮",
    category: "behavior",
    valueMode: "primitive",
    summary: "控制触屏交互按钮，支持默认按钮和自定义文字。",
    defaultValue: true,
    fields: [field("$value", "交互按钮", "interaction", "配置触屏按钮显示方式。")],
  },
  {
    id: "minecraft:liquid_clipped",
    label: "液体交互",
    category: "behavior",
    valueMode: "primitive",
    summary: "控制物品使用时是否能选中液体方块。",
    defaultValue: true,
    fields: [field("$value", "选中液体", "boolean", "启用后可瞄准水和岩浆等液体。")],
  },
  {
    id: "minecraft:max_stack_size",
    label: "最大堆叠数",
    category: "basic",
    summary: "控制单个背包格子最多可以叠加存放多少个该物品。",
    valueMode: "primitive",
    defaultValue: 64,
    fields: [
      {
        key: "$value",
        label: "最大堆叠数量",
        description: "范围 1~64，超过 1 的物品通常不应再配置耐久度。",
        type: "integer",
        min: 1,
        max: 64,
        step: 1,
        unit: "个",
      },
    ],
  },
  {
    id: "minecraft:damage",
    label: "近战攻击伤害",
    category: "combat",
    summary: "手持该物品攻击生物时造成的额外近战伤害值。",
    valueMode: "primitive",
    defaultValue: 6,
    fields: [
      {
        key: "$value",
        label: "伤害数值",
        description: "整数值，越大单次攻击扣血越多。",
        type: "integer",
        min: 0,
        max: 32767,
        step: 1,
        unit: "点",
      },
    ],
  },
  {
    id: "minecraft:durability",
    label: "耐久度",
    category: "equipment",
    summary: "让物品具有损耗机制，使用、攻击或防御时会消耗耐久，归零后损毁。",
    valueMode: "object",
    defaultValue: { max_durability: 500 },
    fields: [
      {
        key: "max_durability",
        label: "最大耐久值",
        description: "物品在完全损坏前可承受的损耗次数。",
        type: "integer",
        min: 1,
        step: 1,
        unit: "点",
      },
      field(
        "damage_chance",
        "耐久损耗概率（%）",
        "range",
        "可设 0 到 100，未设置时默认为 100。",
        100,
      ),
    ],
  },
  {
    id: "minecraft:hand_equipped",
    label: "武器手持姿态",
    category: "visual",
    summary: "决定角色拿在手上时的渲染方式：开启后像剑/镐一样斜握，关闭则像普通材料/苹果。",
    valueMode: "primitive",
    defaultValue: true,
    fields: [
      {
        key: "$value",
        label: "启用武器/工具握持姿态",
        description: "开启后第一人称与第三人称都会按工具角度手持。",
        type: "boolean",
      },
    ],
  },
  {
    id: "minecraft:glint",
    label: "附魔流光特效",
    category: "visual",
    summary: "无需真正附魔，直接让物品图标和模型表面泛起紫色附魔流光动画。",
    valueMode: "primitive",
    defaultValue: true,
    fields: [
      {
        key: "$value",
        label: "显示紫色流光",
        description: "开启后物品始终带有附魔发光效果。",
        type: "boolean",
      },
    ],
  },
  {
    id: "minecraft:rarity",
    label: "稀有度名称颜色",
    category: "visual",
    summary: "决定物品名称在背包和物品栏中显示的品质颜色。",
    valueMode: "primitive",
    defaultValue: "rare",
    fields: [
      {
        key: "$value",
        label: "稀有度等级",
        description: "仅影响名称颜色和品质感，不直接改动战斗数值。",
        type: "enum",
        options: [
          { value: "common", label: "普通（白色）" },
          { value: "uncommon", label: "罕见（黄色）" },
          { value: "rare", label: "稀有（青色）" },
          { value: "epic", label: "史诗（紫色）" },
        ],
      },
    ],
  },
  {
    id: "minecraft:food",
    label: "食物属性",
    category: "food",
    summary: "让物品可以被玩家食用并恢复饥饿值与饱和度。",
    valueMode: "object",
    defaultValue: {
      nutrition: 6,
      saturation_modifier: 0.6,
      can_always_eat: false,
    },
    fields: [
      {
        key: "nutrition",
        label: "回复饥饿值",
        description: "食用后恢复的饥饿点数（2 点 = 1 个鸡腿图标）。",
        type: "integer",
        min: 0,
        step: 1,
        unit: "点",
      },
      {
        key: "saturation_modifier",
        label: "饱和度倍率",
        description: "决定食用后的抗饿持久度倍率。",
        type: "number",
        min: 0,
        step: 0.1,
      },
      {
        key: "can_always_eat",
        label: "满饥饿度也可食用",
        description: "开启后即使饥饿条已满也能吃。",
        type: "boolean",
      },
      field("using_converts_to", "食用后转化为", "item", "例如蘑菇煲吃完后返还碗。留空则不转化。"),
    ],
  },
  {
    id: "minecraft:use_modifiers",
    label: "使用动作与时长",
    category: "food",
    summary: "设定玩家长按右键使用物品（吃食物、蓄力、施法）所需时间及期间移速。",
    valueMode: "object",
    defaultValue: {
      use_duration: 1.6,
      movement_modifier: 0.35,
    },
    fields: [
      {
        key: "use_duration",
        label: "使用耗时",
        description: "玩家按住使用键持续多少秒后触发完成。",
        type: "number",
        min: 0,
        step: 0.1,
        unit: "秒",
      },
      {
        key: "movement_modifier",
        label: "使用期间移速倍率",
        description: "0~1 之间，1 为全速移动，0 为原地定身。",
        type: "number",
        min: 0,
        max: 1,
        step: 0.05,
      },
      {
        ...field("emit_vibrations", "发出振动", "boolean", "开始与结束使用时发出振动。"),
        fallback: true,
      },
      field("start_sound", "开始音效", "string", "开始使用时播放的音效事件。"),
      {
        ...field(
          "start_using",
          "开始使用时机",
          "enum",
          "仅在其他组件尚未开始使用时启动，或始终重新启动。",
        ),
        fallback: "if_first",
        options: [
          { value: "if_first", label: "仅首次启动（if_first）" },
          { value: "always", label: "总是重新启动（always）" },
        ],
      },
    ],
  },
  {
    id: "minecraft:use_animation",
    label: "使用动画类型",
    category: "visual",
    summary: "长按使用物品时播放的手部动作和声音表现。",
    valueMode: "primitive",
    defaultValue: "eat",
    fields: [
      {
        key: "$value",
        label: "动画风格",
        description: "决定玩家长按使用该物品时的视角动作。",
        type: "enum",
        options: [
          { value: "eat", label: "进食（eat）" },
          { value: "none", label: "无动画（none）" },
          { value: "camera", label: "相机（camera）" },
          { value: "drink", label: "饮用（drink）" },
          { value: "bow", label: "拉弓（bow）" },
          { value: "crossbow", label: "弩蓄力（crossbow）" },
          { value: "block", label: "格挡（block）" },
          { value: "spear", label: "投掷蓄力（spear）" },
          { value: "brush", label: "刷子（brush）" },
          { value: "spyglass", label: "望远镜（spyglass）" },
        ],
      },
    ],
  },
  {
    id: "minecraft:cooldown",
    label: "使用冷却（CD）",
    category: "behavior",
    summary: "每次使用后进入冷却时间，防止技能道具或消耗品被无限连点。",
    valueMode: "object",
    defaultValue: {
      category: "custom_skill",
      duration: 3,
    },
    fields: [
      {
        key: "category",
        label: "冷却分组名",
        description: "英文标识，同一分组的多个物品会共享冷却计时。",
        type: "string",
        placeholder: "例如：fire_staff",
      },
      {
        key: "duration",
        label: "冷却时长",
        description: "使用一次后需要等待多少秒才能再次触发。",
        type: "number",
        min: 0,
        step: 0.05,
        unit: "秒",
      },
      {
        ...field("type", "触发动作", "enum", "使用或攻击后进入冷却。"),
        fallback: "use",
        options: [
          { value: "use", label: "使用物品" },
          { value: "attack", label: "攻击" },
        ],
      },
    ],
  },
  {
    id: "minecraft:wearable",
    label: "可穿戴护甲",
    category: "equipment",
    summary: "允许将物品穿在角色的装备槽位上，并提供护甲防御值。",
    valueMode: "object",
    defaultValue: {
      slot: "slot.armor.chest",
      protection: 6,
    },
    fields: [
      {
        key: "slot",
        label: "穿戴槽位",
        description: "决定该装备能穿在身体哪个部位。",
        type: "enum",
        options: [
          { value: "slot.armor.head", label: "头部（头盔）" },
          { value: "slot.armor.chest", label: "胸部（胸甲）" },
          { value: "slot.armor.legs", label: "腿部（护腿）" },
          { value: "slot.armor.feet", label: "脚部（靴子）" },
          { value: "slot.weapon.offhand", label: "副手槽位" },
          { value: "slot.weapon.mainhand", label: "主手槽位" },
          { value: "slot.armor.body", label: "动物躯干护甲" },
        ],
      },
      {
        key: "protection",
        label: "护甲防御值",
        description: "装备后提供的护甲点数（2 点 = 1 个完整护甲图标）。",
        type: "integer",
        min: 0,
        step: 1,
        unit: "点",
      },
      field(
        "hides_player_location",
        "隐藏玩家位置",
        "boolean",
        "穿戴时在定位地图与定位栏中隐藏位置。",
      ),
    ],
  },
  {
    id: "minecraft:enchantable",
    label: "允许附魔",
    category: "equipment",
    summary: "允许该物品在附魔台和铁砧上获得对应类别的原版附魔。",
    valueMode: "object",
    defaultValue: {
      slot: "sword",
      value: 14,
    },
    fields: [
      {
        key: "slot",
        label: "可附魔类别",
        description: "决定附魔台会给它刷出哪一类附魔（如锋利、效率、保护）。",
        type: "enum",
        options: [
          { value: "sword", label: "剑类（锋利/击退/火焰附加等）" },
          { value: "pickaxe", label: "镐类（效率/时运/精准采集等）" },
          { value: "axe", label: "斧类" },
          { value: "shovel", label: "铲类" },
          { value: "bow", label: "弓类" },
          { value: "armor_head", label: "头盔类" },
          { value: "armor_torso", label: "胸甲类" },
          { value: "armor_legs", label: "护腿类" },
          { value: "armor_feet", label: "靴子类" },
          { value: "all", label: "通用（所有附魔）" },
          { value: "none", label: "无" },
          { value: "g_armor", label: "全部护甲" },
          { value: "spear", label: "三叉戟" },
          { value: "crossbow", label: "弩" },
          { value: "melee_spear", label: "长矛" },
          { value: "g_tool", label: "通用工具" },
          { value: "hoe", label: "锄" },
          { value: "shears", label: "剪刀" },
          { value: "flintsteel", label: "打火石" },
          { value: "shield", label: "盾牌" },
          { value: "g_digging", label: "挖掘工具" },
          { value: "fishing_rod", label: "钓鱼竿" },
          { value: "carrot_stick", label: "胡萝卜钓竿" },
          { value: "elytra", label: "鞘翅" },
          { value: "cosmetic_head", label: "装饰头饰" },
        ],
      },
      {
        key: "value",
        label: "附魔亲和度",
        description: "数值越高在附魔台越容易抽到高等级与多条附魔。",
        type: "integer",
        min: 0,
        step: 1,
      },
    ],
  },
  {
    id: "minecraft:fuel",
    label: "熔炉燃料",
    category: "behavior",
    summary: "让物品可以放进熔炉燃料格作为燃料燃烧。",
    valueMode: "object",
    defaultValue: {
      duration: 80,
    },
    fields: [
      {
        key: "duration",
        label: "燃烧时长",
        description: "单个物品在熔炉内持续燃烧的秒数（每 10 秒烧制 1 个产物）。",
        type: "number",
        min: 0.05,
        step: 0.05,
        unit: "秒",
      },
    ],
  },
  {
    id: "minecraft:allow_off_hand",
    label: "允许放入副手",
    category: "behavior",
    summary: "开启后玩家可以把该物品放进左手（副手）装备槽。",
    valueMode: "primitive",
    defaultValue: true,
    fields: [
      {
        key: "$value",
        label: "可装备于副手",
        description: "关闭则只能放主手或普通背包格。",
        type: "boolean",
      },
    ],
  },
  {
    id: "minecraft:can_destroy_in_creative",
    label: "创造模式破坏方块",
    category: "behavior",
    summary: "控制玩家在创造模式手持该物品左键时，是否会直接敲碎方块。",
    valueMode: "primitive",
    defaultValue: false,
    fields: [
      {
        key: "$value",
        label: "允许在创造模式敲碎方块",
        description: "关闭后创造模式手持左键不会敲碎方块。",
        type: "boolean",
      },
    ],
  },
  {
    id: "minecraft:should_despawn",
    label: "掉落物自动消失",
    category: "behavior",
    summary: "控制该物品掉在地上 5 分钟后是否会被系统自动清理消失。",
    valueMode: "primitive",
    defaultValue: false,
    fields: [
      {
        key: "$value",
        label: "5 分钟后自动消失",
        description: "关闭后掉在地上不会因超时而清除。",
        type: "boolean",
      },
    ],
  },
  {
    id: "minecraft:icon",
    label: "贴图图标键名",
    category: "basic",
    summary: "指定该物品在背包中使用的贴图名称，必须已在 RP/textures/item_texture.json 注册。",
    valueMode: "primitive",
    defaultValue: "myteam_item",
    fields: [
      {
        key: "$value",
        label: "图标键名（texture_data key）",
        description: "与资源包 item_texture.json 中的键名保持完全一致。",
        type: "icons",
        placeholder: "例如：myteam_ruby_sword",
      },
    ],
  },
  {
    id: "minecraft:display_name",
    label: "显示名称键",
    category: "basic",
    summary: "绑定物品的显示名称，既可填本地化键（如 item.xxx.name），也可直接填纯文本。",
    valueMode: "object",
    defaultValue: {
      value: "item.myteam:custom.name",
    },
    fields: [
      {
        key: "value",
        label: "名称文本或语言键",
        description: "填 item.命名空间:id.name 时会自动读取多语言翻译。",
        type: "string",
        placeholder: "item.myteam:ruby_sword.name",
      },
    ],
  },
];

const catalogMap = new Map<string, BedrockComponentSpec>(
  ITEM_COMPONENT_CATALOG.map((spec) => [spec.id, spec]),
);

export function getItemComponentSpec(componentId: string): BedrockComponentSpec | undefined {
  return catalogMap.get(componentId);
}
