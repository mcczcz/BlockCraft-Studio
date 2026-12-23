import { biomeTest, distribution, oreRule } from "./feature.js";

// Microsoft Learn, Bedrock stable. Keys are relative to the object being edited.
const content = "https://learn.microsoft.com/en-us/minecraft/creator/reference/content/";
export function featureDocs(type: string) {
  const page =
    type === "feature_rules"
      ? "featurerulesreference/examples/featurerulescomponents/feature_rules_document"
      : "featuresreference/examples/features/minecraft_" + type + "_feature";
  return content + page + "?view=minecraft-bedrock-stable";
}
export const featureList =
  content + "featuresreference/examples/featurelist?view=minecraft-bedrock-stable";
export type FeatureOption = {
  label: string;
  initial: unknown;
  note: string;
  group?: "树干" | "树冠";
};
type Options = Record<string, FeatureOption>;
function option(
  label: string,
  initial: unknown,
  note: string,
  group?: FeatureOption["group"],
): FeatureOption {
  return { label, initial, note, group };
}
const range = (range_min: number, range_max: number) => ({ range_min, range_max });
const replace = option(
  "可替换方块",
  ["minecraft:stone"],
  "只允许覆盖列表中的方块。省略时不限制替换目标。",
);
const sides: Options = Object.fromEntries(
  Object.entries({
    top: "上方",
    bottom: "下方",
    north: "北面",
    south: "南面",
    east: "东面",
    west: "西面",
    all: "所有方向",
    sides: "水平四面",
  }).map(([id, label]) => [id, option(label, ["minecraft:stone"], "设置该方向要匹配的相邻方块。")]),
);
const decoration = {
  decoration_chance: 0.25,
  decoration_block: "minecraft:vine",
  num_steps: 2,
  step_direction: "down",
};
const decorateTrunk = option(
  "树干装饰",
  decoration,
  "沿树干放置装饰方块，可设置概率、方向和步数。",
);
const decorateCanopy = option("树冠装饰", decoration, "在树冠上放置藤蔓等装饰方块。");
const decorationFields = {
  decoration_blocks_sequence: option(
    "装饰方块序列",
    [{ block: "minecraft:vine", count: range(1, 2) }],
    "按序放置方块。设置后不使用步数。",
  ),
  decoration_block: option("装饰方块", "minecraft:vine", "用于装饰的方块。"),
  num_steps: option("步数", 2, "连续放置的装饰方块数。"),
  step_direction: option("延伸方向", "down", "装饰从起点延伸的方向。"),
};
const trunks: Options = {
  poplar_trunk: option(
    "杨树树干",
    { trunk_height: range(7, 10), trunk_block: "minecraft:birch_log" },
    "可以设置支撑树叶的枝条数量。",
    "树干",
  ),
  trunk: option(
    "普通树干",
    { trunk_block: "minecraft:oak_log", trunk_height: range(4, 6) },
    "使用高度范围和树干方块生成直立树干。",
    "树干",
  ),
  acacia_trunk: option(
    "金合欢树干",
    {
      trunk_block: "minecraft:acacia_log",
      trunk_width: 1,
      trunk_height: { base: 4, intervals: [2], min_height_for_canopy: 3 },
      trunk_lean: {
        allow_diagonal_growth: true,
        lean_height: range(2, 3),
        lean_steps: range(3, 4),
      },
    },
    "允许斜向生长，可增加分枝。",
    "树干",
  ),
  cherry_trunk: option(
    "樱花树干",
    {
      trunk_block: "minecraft:cherry_log",
      trunk_height: { base: 7, intervals: [3] },
      branches: {
        branch_horizontal_length: range(2, 4),
        branch_start_offset_from_top: range(-4, -3),
        branch_end_offset_from_top: range(-1, 1),
      },
    },
    "用水平长度和高度偏移控制枝条。",
    "树干",
  ),
  fallen_trunk: option(
    "倒木",
    { trunk_block: "minecraft:oak_log", log_length: range(3, 5) },
    "倒伏的原木，可配置树桩及附着地物。",
    "树干",
  ),
  fancy_trunk: option(
    "分枝树干",
    {
      trunk_block: "minecraft:oak_log",
      trunk_width: 1,
      trunk_height: { base: 5, variance: 6, scale: 1 },
      branches: { slope: 0.38, density: 1, min_altitude_factor: 0.2 },
      width_scale: 1,
      foliage_altitude_factor: 0.6,
    },
    "按高度、密度和斜率生成枝条。",
    "树干",
  ),
  mangrove_trunk: option(
    "红树树干",
    {
      trunk_block: "minecraft:mangrove_log",
      trunk_width: 1,
      trunk_height: { base: 3, height_rand_a: 3, height_rand_b: 2 },
    },
    "树高含两段随机增量。",
    "树干",
  ),
  mega_trunk: option(
    "巨型树干",
    {
      trunk_block: "minecraft:jungle_log",
      trunk_width: 2,
      trunk_height: { base: 10, intervals: [4, 5] },
    },
    "较宽的树干，可设置多段随机高度。",
    "树干",
  ),
};
const oak = "minecraft:oak_leaves";
const spruce = "minecraft:spruce_leaves";
const canopies: Options = {
  poplar_canopy: option(
    "杨树树冠",
    {
      leaf_block: "minecraft:birch_leaves",
      branch_block: "minecraft:birch_log",
      radius: [{ value: 2, weight: 1 }],
      height: range(4, 6),
    },
    "按权重选择树冠半径。",
    "树冠",
  ),
  canopy: option(
    "普通树冠",
    { leaf_block: oak, canopy_offset: { min: -2, max: 0 } },
    "通过偏移、宽度和斜率控制轮廓。",
    "树冠",
  ),
  acacia_canopy: option(
    "金合欢树冠",
    { leaf_block: "minecraft:acacia_leaves", canopy_size: 3 },
    "扁平树冠，可简化轮廓。",
    "树冠",
  ),
  cherry_canopy: option(
    "樱花树冠",
    {
      leaf_block: "minecraft:cherry_leaves",
      height: 4,
      radius: 3,
      wide_bottom_layer_hole_chance: 0.25,
      corner_hole_chance: 0.5,
      hanging_leaves_chance: 0.2,
      hanging_leaves_extension_chance: 0.1,
    },
    "调整底层空隙、角落和下垂树叶。",
    "树冠",
  ),
  fancy_canopy: option(
    "分枝树冠",
    { leaf_block: oak, height: 4, radius: 2 },
    "按层数与半径放置树叶。",
    "树冠",
  ),
  mangrove_canopy: option(
    "红树树冠",
    {
      canopy_height: 3,
      canopy_radius: 3,
      leaf_placement_attempts: 70,
      leaf_blocks: [["minecraft:mangrove_leaves", 1]],
      hanging_block: "minecraft:mangrove_propagule",
      hanging_block_placement_chance: 0.15,
    },
    "在树冠下方生成悬挂方块。",
    "树冠",
  ),
  mega_canopy: option(
    "巨型树冠",
    { leaf_block: "minecraft:jungle_leaves", canopy_height: 4, base_radius: 3 },
    "从基础半径向上生成树冠。",
    "树冠",
  ),
  mega_pine_canopy: option(
    "巨型松树树冠",
    { leaf_block: spruce, canopy_height: 6, base_radius: 3, radius_step_modifier: 0.5 },
    "按层调整松树树冠半径。",
    "树冠",
  ),
  pine_canopy: option(
    "松树树冠",
    { leaf_block: spruce, canopy_height: 5, base_radius: 2 },
    "设置松树树冠高度和底部半径。",
    "树冠",
  ),
  roofed_canopy: option(
    "覆顶树冠",
    {
      leaf_block: "minecraft:dark_oak_leaves",
      canopy_height: 3,
      core_width: 2,
      outer_radius: 2,
      inner_radius: 3,
    },
    "分别控制顶层、底层和中间层半径。",
    "树冠",
  ),
  spruce_canopy: option(
    "云杉树冠",
    { leaf_block: spruce, lower_offset: 1, upper_offset: 2, max_radius: 3 },
    "使用上下偏移和最大半径。",
    "树冠",
  ),
  random_spread_canopy: option(
    "随机扩展树冠",
    { canopy_height: 2, canopy_radius: 3, leaf_placement_attempts: 60, leaf_blocks: [[oak, 1]] },
    "在指定范围内按权重放置树叶。",
    "树冠",
  ),
};
const heightModifier = option("高度修正", range(0, 1), "调整树干高度。");
const core = option("核心宽度", 2, "与树干宽度对应。");
const simplify = option("简化树冠", true, "使用简化的树叶排列方式。");
const cave = {
  fill_with: option("填充方块", "minecraft:air", "雕刻出的洞穴使用此方块填充。"),
  y_scale: option("纵向缩放", range(0.6, 1), "设置 Y 轴缩放范围。"),
  horizontal_radius_multiplier: option("水平半径倍率", range(0.8, 1.2), "调整洞穴水平方向的大小。"),
  vertical_radius_multiplier: option("垂直半径倍率", range(0.8, 1.2), "调整洞穴垂直方向的大小。"),
  floor_level: option("底部高度", range(-1, -0.4), "设置洞穴底部的相对高度范围。"),
  height_limit: option("雕刻高度上限", 64, "只在指定高度限制内尝试雕刻。"),
  skip_carve_chance: option("跳过雕刻的概率分母", 15, "跳过概率为 1 除以该值。"),
  width_modifier: option("半径修正", 0, "从洞穴中心增加的半径，可使用 Molang。"),
};
export const catalog: Record<string, Options> = {
  cave_carver: cave,
  nether_cave_carver: cave,
  underwater_cave_carver: {
    ...cave,
    replace_air_with: option("空气替换方块", "minecraft:flowing_water", "替换水下洞穴中的空气。"),
  },
  crevasse: {
    max_length: option("最大长度", 16, "裂谷两端之间的最大长度。"),
    max_width: option("最大宽度", 4, "裂谷横截面的最大宽度。"),
    min_footprint: option("最小连通面积", 10, "开始雕刻前要求的水平连通方块数量。"),
    twistiness: option("弯曲程度", 4, "控制裂谷路径的水平弯曲幅度。"),
    carve_depth: option("雕刻深度", range(6, 10), "从起点地表向下雕刻的深度范围。"),
    fill_depth: option("填充深度", range(4, 6), "从此深度开始向下填充。"),
    surface_block: option("地表方块", "minecraft:ice", "覆盖裂谷开口，省略时保留开口。"),
    fill_block: option("填充方块", "minecraft:water", "填充裂谷底部，省略时底部留空。"),
  },
  geode: {
    inner_placements: option(
      "内部装饰方块",
      ["minecraft:amethyst_cluster"],
      "在晶洞内层放置的方块列表。",
    ),
  },
  partially_exposed_blob: {
    exposed_face: option("裸露面", "up", "允许接触空气或水的面，默认朝上。"),
  },
  search: { required_successes: option("所需成功次数", 1, "未找到足够多的位置时不放置地物。") },
  surface_relative_threshold: {
    minimum_distance_below_surface: option("地表下最小深度", 2, "距离估算地表至少需要的格数。"),
  },
  snap_to_surface: {
    surface: option("吸附表面", "floor", "指定要寻找的表面方向。"),
    allow_air_placement: option("允许穿过空气", true, "搜索时可以穿过空气。"),
    allow_non_air_placement: option("允许穿过非空气方块", false, "起点不在空气和水中时生效。"),
    allow_underwater_placement: option("允许穿过水", false, "允许搜索水下的表面。"),
    allowed_surface_blocks: option("允许吸附的表面", ["minecraft:stone"], "限制允许吸附的方块。"),
    embed_in_surface: option("嵌入表面", true, "放在找到的表面方块内。格式版本至少为 1.26.20。"),
  },
  height_difference_filter: {
    max_allowed_upward_height_diff: option("最大上升高差", 8, "向上允许的最大高度差。"),
    min_required_upward_height_diff: option("最小上升高差", 1, "向上必须达到的高度差。"),
    max_allowed_downward_height_diff: option("最大下降高差", 8, "向下允许的最大高度差。"),
    min_required_downward_height_diff: option("最小下降高差", 1, "向下必须达到的高度差。"),
  },
  horizontal_tree_decoration: {
    allow_adjacent: option("允许相邻", false, "关闭时相同装饰方块之间至少间隔一格。"),
    bark_side_only: option("仅限树皮侧", true, "避开原木的切面。"),
  },
  multi_block: {
    may_replace: { ...replace, initial: ["minecraft:air"] },
    randomize_rotation: option("随机旋转", true, "要求方块具有水平方向状态。"),
    enforce_placement_rules: option("遵守放置规则", true, "检查多格方块各部分的放置条件。"),
  },
  multipart_block_column: {
    direction: option("延伸方向", "UP", "省略时向上生成。"),
    may_place_on: option("允许放置的基底", ["minecraft:stone"], "限制柱子可以放置在哪些方块上。"),
    may_replace: { ...replace, initial: ["minecraft:air"] },
  },
  multiface: {
    can_place_on: option("允许附着的方块", ["minecraft:stone"], "限制多面方块的附着基底。"),
  },
  single_block: {
    enforce_placement_rules: option("遵守放置规则", true, "检查方块是否可以放在当前位置。"),
    enforce_survivability_rules: option("遵守存活规则", true, "检查放置后方块能否存活。"),
    may_replace: { ...replace, initial: ["minecraft:air"] },
    may_attach_to: option(
      "允许附着",
      { bottom: ["minecraft:grass_block"] },
      "限制可以附着的方向和方块。",
    ),
    may_not_attach_to: option(
      "禁止附着",
      { bottom: ["minecraft:water"] },
      "排除指定方向的相邻方块。",
    ),
    randomize_rotation: option("随机旋转", true, "随机选择方块朝向。"),
  },
  may_attach_to: {
    ...sides,
    diagonal: option("对角方向", ["minecraft:stone"], "匹配对角方向的相邻方块。"),
    min_sides_must_attach: option("最少附着面数", 1, "要求同时满足的面数，范围为 1 到 4。"),
    auto_rotate: option("自动旋转", true, "旋转方块以适应附着面。"),
  },
  may_not_attach_to: {
    ...sides,
    diagonal: option("对角方向", ["minecraft:stone"], "禁止对角相邻的方块。"),
  },
  ore: {
    discard_chance_on_air_exposure: option(
      "暴露时舍弃概率",
      0.5,
      "相邻方块为空气时取消放置的概率，范围为 0 到 1。",
    ),
    replace_rules: option("替换规则", [oreRule], "按顺序检查，每个位置只应用第一条匹配的规则。"),
  },
  replace_rules: { may_replace: replace },
  aggregate: {
    early_out: option("提前结束", "first_success", "在首次成功或首次失败时停止放置剩余地物。"),
  },
  scatter: {
    project_input_to_floor: option("贴合地表", true, "将散布位置的 Y 坐标对齐地形高度。"),
  },
  structure_template: {
    ground_level: option("地面层", 0, "用该 Y 层判断接地和平整度，并向下偏移结构。"),
    rotate_around_center: option("绕中心旋转", true, "绕结构中心改变朝向。"),
    facing_direction: option("朝向", "random", "可选东南西北或随机。"),
    adjustment_radius: option("调整半径", 4, "在 0 到 16 格内寻找最近的合适位置。"),
  },
  constraints: {
    block_intersection: option(
      "方块相交限制",
      { block_allowlist: ["minecraft:air"] },
      "结构只允许与列表中的方块相交。",
    ),
    leveled: option("平整度限制", { max_steepness: 2 }, "限制放置点与四边地形采样点的最大高差。"),
  },
  leveled: { max_steepness: option("最大高差", 2, "地形允许的最大高差，默认 2 格。") },
  block_intersection: {
    only_check_intersection_for_motion_blocking_blocks: option(
      "只检查阻挡移动的方块",
      true,
      "忽略结构内不阻挡移动的方块。",
    ),
  },
  growing_plant: {
    age: option("顶端年龄", range(0, 3), "生成时植物顶端的年龄范围。"),
    allow_water: option("水中放置", true, "允许在水中生成植物方块。"),
  },
  vegetation_patch: {
    surface: option("生长表面", "floor", "从地面或顶面生长。"),
    extra_deep_block_chance: option("额外加深概率", 0.1, "让地面额外增厚一格的概率。"),
    extra_edge_column_chance: option("边缘扩展概率", 0.5, "在斑块边缘生成额外列的概率。"),
    vegetation_chance: option("植被概率", 0.3, "数值越大，斑块上的植被越密集。"),
    waterlogged: option("含水", true, "使斑块的地面方块含水。"),
  },
  tree: {
    ...trunks,
    ...canopies,
    mangrove_roots: option(
      "红树根系",
      {
        max_root_width: 4,
        max_root_length: 8,
        root_block: "minecraft:mangrove_roots",
        muddy_root_block: "minecraft:muddy_mangrove_roots",
        mud_block: "minecraft:mud",
        y_offset: 1,
        roots_may_grow_through: ["minecraft:air", "minecraft:water"],
      },
      "设置根系宽度、长度和泥中根方块。",
    ),
    base_block: option("基底方块", ["minecraft:dirt"], "树木底部放置的方块。"),
    base_cluster: option(
      "基底方块簇",
      { may_replace: ["minecraft:dirt"], num_clusters: 2, cluster_radius: 2 },
      "在树木底部生成方块簇。",
    ),
    may_grow_on: option("允许生长的地面", ["minecraft:grass_block"], "允许树木扎根的方块。"),
    may_grow_through: option("可穿过方块", ["minecraft:air"], "允许树木生长穿过的方块。"),
    may_replace: { ...replace, initial: ["minecraft:air", oak] },
  },
  trunk: {
    height_modifier: heightModifier,
    can_be_submerged: option("允许浸没", { max_depth: 2 }, "设置树干最大浸没深度。"),
    trunk_decoration: decorateTrunk,
  },
  poplar_trunk: {
    trunk_decoration: decorateTrunk,
    log_decoration_feature: option("原木装饰地物", "", "选择装饰树干的地物。"),
    remaining_trunk_height_above_branches: option(
      "枝条以上树干高度",
      range(1, 2),
      "支撑枝条以上保留的树干长度。",
    ),
    amount_of_foliage_support_branches: option(
      "支撑枝条数量",
      range(2, 4),
      "用于支撑树叶的枝条数量。",
    ),
  },
  poplar_canopy: {
    side_hole_chance: option("侧面空隙概率", 0.2, "在树冠侧面产生空隙的概率。"),
    trunk_width: option("树干宽度", 1, "树冠内的树干宽度。"),
  },
  branch_canopy: Object.fromEntries(
    Object.entries(canopies).filter(
      ([id]) => !["random_spread_canopy", "poplar_canopy"].includes(id),
    ),
  ),
  acacia_branches: {
    branch_canopy: option(
      "分枝树冠",
      { acacia_canopy: canopies.acacia_canopy!.initial },
      "在枝条端部使用独立树冠。",
    ),
  },
  cherry_branches: {
    branch_canopy: option(
      "分枝树冠",
      { cherry_canopy: canopies.cherry_canopy!.initial },
      "为樱花枝条指定树冠。",
    ),
    tree_type_weights: option(
      "枝型权重",
      { one_branch: 1, two_branches: 1, two_branches_and_trunk: 1 },
      "调整不同分枝形态的相对权重。",
    ),
  },
  mega_branches: {
    branch_canopy: option(
      "分枝树冠",
      { mega_canopy: canopies.mega_canopy!.initial },
      "为巨型树的枝条指定树冠。",
    ),
  },
  acacia_height: {
    intervals: option("随机增量区间", [2], "每段分别生成高度增量。"),
    min_height_for_canopy: option("树冠最低高度", 3, "开始放置树冠的最低高度。"),
  },
  random_height: { intervals: option("随机增量区间", [2], "每段分别生成高度增量。") },
  acacia_trunk: {
    trunk_decoration: decorateTrunk,
    branches: option(
      "分枝",
      { branch_length: 3, branch_position: 2, branch_chance: 0.5 },
      "设置分枝长度、位置和概率。",
    ),
  },
  trunk_lean: { lean_length: option("倾斜段长度", range(1, 2), "倾斜枝条在 Y 轴上的长度。") },
  fallen_trunk: {
    trunk_decoration: decorateTrunk,
    height_modifier: heightModifier,
    stump_height: option("树桩高度", 1, "倒木留下的树桩高度。"),
    log_decoration_feature: option("原木装饰地物", "", "选择沿原木放置的地物 ID。"),
  },
  mangrove_trunk: {
    trunk_decoration: decorateTrunk,
    branches: option(
      "分枝",
      { branch_length: 3, branch_steps: 2, branch_chance: 0.5 },
      "控制分枝长度、步数和概率。",
    ),
  },
  mega_trunk: {
    trunk_decoration: decorateTrunk,
    branches: option(
      "分枝",
      {
        branch_length: 4,
        branch_slope: 0.5,
        branch_interval: 2,
        branch_altitude_factor: { min: 0.3, max: 0.8 },
      },
      "设置分枝间隔、斜率与高度比例。",
    ),
  },
  canopy: {
    canopy_decoration: decorateCanopy,
    min_width: option("最小宽度", 1, "树冠最窄处的宽度。"),
    canopy_slope: option("树冠斜率", { rise: 1, run: 2 }, "使用上升量与水平距离的比值。"),
    variation_chance: option("树叶变化概率", 0.5, "控制各层树叶的密度。"),
  },
  acacia_canopy: { simplify_canopy: simplify },
  cherry_canopy: { trunk_width: option("树干宽度", 1, "设置树冠中心的树干宽度。") },
  mega_canopy: { core_width: core, simplify_canopy: simplify },
  mega_pine_canopy: { core_width: core },
  mangrove_canopy: { canopy_decoration: decorateCanopy },
  mangrove_roots: {
    above_root: option(
      "根部上方装饰",
      { above_root_block: "minecraft:moss_carpet", above_root_chance: 0.3 },
      "在根的上方放置装饰方块。",
    ),
    root_decoration: option("根部装饰", decoration, "沿树根放置装饰方块。"),
  },
  trunk_decoration: decorationFields,
  canopy_decoration: decorationFields,
  root_decoration: decorationFields,
  feature_rules: {
    distribution: option("生成分布", distribution(), "设置每组尝试次数、概率和各坐标的分布。"),
  },
  conditions: {
    "minecraft:biome_filter": option(
      "生物群系筛选",
      [biomeTest],
      "根据群系标签选择允许生成的环境。",
    ),
  },
  distribution: {
    scatter_chance: option("整组生成概率", 100, "每组判断一次，可使用百分比、分数或 Molang。"),
    coordinate_eval_order: option(
      "坐标计算顺序",
      "xzy",
      "坐标表达式依赖其他轴时，先计算被依赖的轴。",
    ),
  },
};
