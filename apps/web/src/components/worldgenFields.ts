import {
  definition,
  field,
  choice,
  group,
  list,
  map,
  identifier,
  type FieldSpec,
} from "./packFields.js";

// Microsoft Learn · WorldgenReference, DimensionReference and CameraSystem/AimAssistPresets
const start = { type: "constant", value: { absolute: 0 } };
const placement = { type: "minecraft:random_spread", salt: 27481, spacing: 34, separation: 8 };
const element = {
  element_type: "minecraft:single_pool_element",
  projection: "rigid",
  location: "mystructure:example",
};
const filter = { test: "has_biome_tag", operator: "==", value: "overworld" };
const predicate = { predicate_type: "minecraft:block_match", block: "minecraft:stone" };
const rule = { input_predicate: predicate, output_state: { name: "minecraft:stonebrick" } };
const processor = { processor_type: "minecraft:rule", rules: [rule] };
const dim = {
  "minecraft:dimension_height": { min_y: 0, height_range: 256 },
  "minecraft:generation": { generator_type: "void" },
};
const category = { name: "default", priorities: {} };
const description = group("基本信息", { identifier: "" }, { identifier }, { required: true });
const weight = field("相对权重", 1);
const blockFilter = group("匹配条件", predicate, {
  predicate_type: choice(
    "匹配方式",
    "minecraft:block_match",
    "minecraft:random_block_match",
    "minecraft:always_true",
    "minecraft:tag_match",
  ),
  block: field("方块 ID", "minecraft:stone"),
  probability: field("概率", 0.5),
  tag: field("标签", ""),
});
const height = group(
  "高度锚点",
  { absolute: 0 },
  {
    absolute: field("绝对高度", 0),
    above_bottom: field("距底部", 0),
    below_top: field("距顶部", 0),
  },
);
const structures = {
  jigsaw: group(
    "拼图结构",
    {
      start_height: start,
      step: "surface_structures",
      terrain_adaptation: "none",
      max_depth: 7,
      max_distance_from_center: 80,
      biome_filters: [filter],
      heightmap_projection: "world_surface",
    },
    {
      description,
      start_pool: field("起始模板池", ""),
      start_jigsaw_name: field("起始拼图块", ""),
      step: field("生成阶段", "surface_structures"),
      max_depth: field("最大递归深度", 7),
      max_distance_from_center: field("中心距离上限", 80),
      dimension_padding: field("维度边界留空", 0),
      heightmap_projection: choice("高度投影", "world_surface", "ocean_floor", "none"),
      terrain_adaptation: choice(
        "地形适配",
        "none",
        "bury",
        "beard_thin",
        "beard_box",
        "encapsulate",
      ),
      liquid_settings: choice("液体处理", "apply_waterlogging", "ignore_waterlogging"),
      start_height: group("起始高度", start, {
        type: choice("分布", "constant", "uniform"),
        value: height,
        min: height,
        max: height,
      }),
      biome_filters: list(
        "群系条件",
        group("条件", filter, {
          test: field("测试", filter.test),
          operator: field("比较", "=="),
          value: field("值", "overworld"),
        }),
      ),
      pool_aliases: list("模板池别名", field("别名", { type: "direct", alias: "", target: "" })),
    },
  ),
  structure_sets: group(
    "结构集",
    { placement },
    {
      description,
      placement: group("分布", placement, {
        type: choice("放置算法", "minecraft:random_spread", "minecraft:concentric_rings"),
        salt: field("随机种子偏移", 27481),
        spacing: field("间距（区块）", 34),
        separation: field("最小间隔（区块）", 8),
        spread_type: choice("分布方式", "linear", "triangular"),
      }),
      structures: list(
        "候选结构",
        group(
          "结构",
          { structure: "", weight: 1 },
          {
            structure: field("拼图结构 ID", ""),
            weight,
          },
        ),
      ),
    },
  ),
  pools: group(
    "结构模板池",
    { elements: [{ weight: 1, element: { element_type: "minecraft:empty_pool_element" } }] },
    {
      description,
      fallback: field("回退模板池", "minecraft:empty"),
      elements: list(
        "模板条目",
        group(
          "模板",
          { weight: 1, element },
          {
            weight,
            element: group("元素", element, {
              element_type: choice(
                "元素类型",
                "minecraft:single_pool_element",
                "minecraft:legacy_single_pool_element",
                "minecraft:feature_pool_element",
                "minecraft:list_pool_element",
                "minecraft:empty_pool_element",
              ),
              location: field("结构模板", element.location, { suggest: "structures" }),
              processors: field("处理器列表 ID", ""),
              projection: choice("投影方式", "rigid", "terrain_matching"),
              feature: field("地物 ID", ""),
              elements: list("子元素", field("模板", element)),
            }),
          },
        ),
      ),
    },
  ),
  processors: group(
    "结构处理器",
    { processors: [processor] },
    {
      description,
      processors: list(
        "依次执行",
        group("处理器", processor, {
          processor_type: choice(
            "处理类型",
            "minecraft:rule",
            "minecraft:block_ignore",
            "minecraft:protected_blocks",
            "minecraft:capped",
          ),
          blocks: list("忽略的方块", field("方块", "minecraft:air")),
          limit: field("数量限制", 1),
          delegate: field("子处理器", processor),
          rules: list(
            "替换规则",
            group("规则", rule, {
              input_predicate: { ...blockFilter, label: "模板方块条件" },
              location_predicate: { ...blockFilter, label: "原位置条件" },
              output_state: group("输出方块", rule.output_state, {
                name: field("方块 ID", "minecraft:stone"),
                states: map("方块状态", field("值", "")),
              }),
              block_entity_modifier: field("方块实体处理", { type: "minecraft:passthrough" }),
            }),
          ),
        }),
      ),
    },
  ),
  dimensions: group(
    "维度",
    { components: dim },
    {
      description,
      components: group("维度组件", dim, {
        "minecraft:dimension_height": group("高度范围", dim["minecraft:dimension_height"], {
          min_y: field("最低 Y", 0),
          height_range: field("总高度", 256),
        }),
        "minecraft:generation": group("生成器", dim["minecraft:generation"], {
          generator_type: field("生成类型", "void"),
        }),
        "minecraft:default_biome": group(
          "默认群系",
          { biome: "minecraft:plains" },
          { biome: field("群系", "minecraft:plains", { suggest: "biomes" }) },
        ),
        "minecraft:clouds": group("云层", { height: 192 }, { height: field("高度", 192) }),
        "minecraft:bounds": group(
          "边界",
          { min: 0, max: 256 },
          { min: field("下界", 0), max: field("上界", 256) },
        ),
      }),
    },
  ),
  aim_presets: group(
    "辅助瞄准预设",
    { default_item_settings: "default", hand_settings: "default" },
    {
      identifier,
      item_settings: map("手持物品", field("分类名称", "default"), { keySuggestions: "items" }),
      default_item_settings: field("物品默认分类", "default"),
      hand_settings: field("空手分类", "default"),
      exclusion_list: group(
        "排除目标",
        {},
        { blocks: list("方块", field("ID", "")), entities: list("实体", field("ID", "")) },
      ),
      liquid_targeting_list: list("可瞄准液体的物品", field("物品", "", { suggest: "items" })),
    },
  ),
  aim_categories: group(
    "辅助瞄准分类",
    { categories: [category] },
    {
      categories: list(
        "分类",
        group("分类", category, {
          name: field("分类名称", "default"),
          entity_default: field("实体默认优先级", 1),
          block_default: field("方块默认优先级", 1),
          priorities: group(
            "优先级",
            {},
            { entities: map("实体", field("优先级", 1)), blocks: map("方块", field("优先级", 1)) },
          ),
        }),
      ),
    },
  ),
};
export const worldRoots = {
  jigsaw: "minecraft:jigsaw",
  pools: "minecraft:template_pool",
  processors: "minecraft:processor_list",
  structure_sets: "minecraft:structure_set",
  dimensions: "minecraft:dimension",
  aim_presets: "minecraft:aim_assist_preset",
  aim_categories: "minecraft:aim_assist_categories",
};
export function worldFields(kind: keyof typeof worldRoots, root: string): FieldSpec {
  return definition(root, structures[kind]);
}
