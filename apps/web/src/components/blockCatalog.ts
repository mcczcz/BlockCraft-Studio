import type { ComponentDefinition } from "./ComponentOptions.js";

// Microsoft Learn · Block Components (Bedrock stable)
// https://learn.microsoft.com/minecraft/creator/reference/content/blockreference/examples/blockcomponents/blockcomponentslist
const faces = ["down", "up", "north", "south", "west", "east"];
const notes = [
  "none",
  "harp",
  "bd",
  "snare",
  "hat",
  "bassattack",
  "flute",
  "bell",
  "guitar",
  "chime",
  "xylophone",
  "iron_xylophone",
  "cow_bell",
  "didgeridoo",
  "bit",
  "banjo",
  "pling",
  "trumpet",
  "trumpet_exposed",
  "trumpet_weathered",
  "trumpet_oxidized",
  "zombie",
  "skeleton",
  "creeper",
  "enderdragon",
  "witherskeleton",
  "piglin",
].map((name) => "note." + name);
const visual = {
  geometry: { identifier: "minecraft:geometry.full_block" },
  material_instances: { "*": { texture: "dirt", render_method: "opaque" } },
};
const offset = { range: { min: -0.125, max: 0.125 }, steps: 0 };

export const blockCatalog: Record<string, ComponentDefinition> = {
  "minecraft:block_entity": {
    label: "方块实体",
    initial: { dynamic_properties: true },
    optional: { container: { slot_count: 27, show_ui_on_interaction: true } },
    note: "可用脚本保存每个方块的属性。容器格数范围为 1 到 54。",
  },
  "minecraft:chest_obstruction": {
    label: "阻挡箱子开启",
    initial: { obstruction_rule: "shape" },
    choices: { obstruction_rule: ["shape", "always", "never"] },
  },
  "minecraft:connection_rule": {
    label: "栅栏与墙连接规则",
    initial: { accepts_connections_from: "all" },
    optional: { enabled_directions: faces.slice(2) },
    choices: { accepts_connections_from: ["all", "none", "only_fences"] },
  },
  "minecraft:crafting_table": {
    label: "工作台",
    initial: { crafting_tags: ["crafting_table"] },
    optional: { table_name: "工作台" },
    note: "只有带匹配标签的配方能在这里合成。",
  },
  "minecraft:destruction_particles": {
    label: "破坏粒子",
    initial: { particle_count: 48 },
    optional: { texture: "dirt", tint_method: "none" },
    choices: {
      tint_method: [
        "none",
        "default_foliage",
        "birch_foliage",
        "evergreen_foliage",
        "dry_foliage",
        "grass",
        "water",
      ],
    },
  },
  "minecraft:embedded_visual": {
    label: "嵌入时的外观",
    initial: visual,
    note: "用于花盆等容器中的外观。请将示例模型和材质替换为项目资源。",
  },
  "minecraft:entity_fall_on": {
    label: "实体坠落事件",
    initial: { minimum_fall_distance: 1 },
    note: "设置脚本收到 onEntityFallOn 事件所需的最小坠落距离。",
  },
  "minecraft:flower_pottable": { label: "可放入花盆", initial: {} },
  "minecraft:instrument_sound": {
    label: "音符盒音色（实验性）",
    initial: { up: "note.harp", down: "note.none" },
    choices: { up: notes, down: notes },
    note: "至少指定一个面。note.none 表示该面不发声。",
  },
  "minecraft:item_visual": {
    label: "方块物品外观",
    initial: visual,
    note: "请将示例模型和材质替换为项目资源。",
  },
  "minecraft:liquid_detection": {
    label: "液体检测与含水",
    initial: {
      detection_rules: [
        { liquid_type: "water", can_contain_liquid: true, on_liquid_touches: "blocking" },
      ],
    },
    note: "检测规则不能为空。目前仅支持水，每种液体只使用第一条规则。",
  },
  "minecraft:movable": {
    label: "活塞移动与黏附",
    initial: { movement_type: "push_pull", sticky: "none" },
    choices: {
      movement_type: ["push_pull", "push", "popped", "immovable"],
      sticky: ["none", "same"],
    },
  },
  "minecraft:placement_filter": {
    label: "放置与存活条件",
    initial: { conditions: [{ allowed_faces: ["up"], block_filter: ["minecraft:grass_block"] }] },
    note: "失去支撑条件后，已放置的方块也会被破坏。",
  },
  "minecraft:precipitation_interactions": {
    label: "降雨与积雪",
    initial: { precipitation_behavior: "obstruct_rain_accumulate_snow" },
    choices: {
      precipitation_behavior: [
        "none",
        "obstruct_rain",
        "obstruct_rain_accumulate_snow",
        "snowlogging",
      ],
    },
  },
  "minecraft:random_offset": {
    label: "随机偏移",
    initial: { x: offset, z: offset },
    optional: { y: { range: { min: 0, max: 0.125 }, steps: 0 } },
  },
  "minecraft:redstone_conductivity": {
    label: "红石导电",
    initial: { redstone_conductor: true, allows_wire_to_step_down: true },
  },
  "minecraft:redstone_consumer": {
    label: "红石信号接收",
    initial: { min_power: 0, propagates_power: false },
  },
  "minecraft:redstone_producer": {
    label: "红石信号输出",
    initial: { power: 15 },
    optional: { connected_faces: faces, strongly_powered_face: "up", transform_relative: false },
    choices: { strongly_powered_face: faces },
  },
  "minecraft:support": {
    label: "支撑形状",
    initial: { shape: "fence" },
    choices: { shape: ["fence", "stair"] },
    note: "楼梯形状需要 vertical_half 状态和 cardinal_direction 或 facing_direction 朝向。",
  },
  "minecraft:tick": {
    label: "定时刻更新",
    initial: { interval_range: [20, 60], looping: true },
    note: "在指定的游戏刻范围内随机选择间隔，通知订阅 onTick 的脚本。",
  },
  "minecraft:transformation": {
    label: "旋转、缩放与平移",
    initial: { rotation: [0, 0, 0], scale: [1, 1, 1], translation: [0, 0, 0] },
    optional: { rotation_pivot: [0, 0, 0], scale_pivot: [0, 0, 0] },
  },
};
