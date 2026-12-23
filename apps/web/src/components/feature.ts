import { TARGET_FORMAT_VERSION, type VfsSnapshot } from "@mc-studio/bedrock";
import { type Row, isRow, obj, readJson, str } from "./blockLoot.js";

export const featurePaths = {
  features: (path: string) => /^BP\/features\/.+\.json$/i.test(path),
  feature_rules: (path: string) => /^BP\/feature_rules\/.+\.json$/i.test(path),
};
export type FeatureKind = keyof typeof featurePaths;
export const templates = {
  single_block: ["单方块", "放置方块，限制可替换的方块"],
  ore: ["矿脉", "按岩层设置矿石和矿脉大小"],
  tree: ["树木", "设置树干、树冠、树叶和生长基底"],
  growing_plant: ["生长型植物", "设置生长方向、高度、茎和顶端"],
  vegetation_patch: ["植被斑块", "铺设地面并在范围内放置植被"],
  structure_template: ["结构模板", "引用 .mcstructure，设置朝向和放置限制"],
  scatter: ["散布", "在给定范围内多次放置子地物"],
  aggregate: ["聚合", "在同一位置放置多个地物，顺序不定"],
  sequence: ["顺序", "以上一个地物的输出位置为起点依次放置"],
  weighted_random: ["加权随机", "根据相对权重选择一个地物"],
  horizontal_tree_decoration: ["树干侧面装饰", "在树干水平方向放置装饰方块"],
  multiface: ["多面附着", "在地面、墙壁或顶面放置并扩散"],
  multi_block: ["多格方块", "放置带有 minecraft:multi_block 特性的方块首段"],
  multipart_block_column: ["分段方块柱", "分别设置底座、中段、过渡段和顶端"],
  partially_exposed_blob: ["局部裸露团块", "放置向指定方向露出的方块团"],
  geode: ["晶洞", "设置晶洞各层、内部晶体和裂隙"],
  fossil: ["化石", "用骨块和矿石生成骨架"],
  crevasse: ["地表裂谷", "沿地表雕刻裂谷并填充底部"],
  cave_carver: ["洞穴雕刻", "仅在预生成阶段雕刻洞穴"],
  nether_cave_carver: ["下界洞穴雕刻", "在下界预生成阶段雕刻洞穴"],
  underwater_cave_carver: ["水下洞穴雕刻", "在预生成阶段雕刻水下洞穴"],
  search: ["区域搜索", "在指定空间内沿轴搜索放置位置"],
  height_difference_filter: ["高差筛选", "根据四周地形高差放置子地物"],
  snap_to_surface: ["吸附表面", "将子地物移至地面、墙面或顶面"],
  surface_relative_threshold: ["地表深度筛选", "仅在主世界地表下方放置子地物"],
} as const;
export type Template = keyof typeof templates;
export const needsFeature = (type: Template) =>
  [
    "vegetation_patch",
    "scatter",
    "aggregate",
    "sequence",
    "weighted_random",
    "search",
    "height_difference_filter",
    "snap_to_surface",
    "surface_relative_threshold",
  ].includes(type);

export const passes: Record<string, string> = {
  pregeneration_pass: "预生成（洞穴雕刻）",
  first_pass: "初始阶段",
  before_underground_pass: "地下生成前",
  underground_pass: "地下",
  after_underground_pass: "地下生成后",
  before_surface_pass: "地表生成前",
  surface_pass: "地表",
  after_surface_pass: "地表生成后",
  before_sky_pass: "天空生成前",
  sky_pass: "天空",
  after_sky_pass: "天空生成后",
  final_pass: "最终阶段",
};
export const biomeTest = { test: "has_biome_tag", operator: "==", value: "overworld" };
export const surface = "query.heightmap(variable.worldx, variable.worldz)";
export const uniform = (min: number, max: number) => ({
  distribution: "uniform",
  extent: [min, max],
});
export function distribution(underground = false) {
  return {
    iterations: underground ? 6 : 1,
    coordinate_eval_order: "xzy",
    x: uniform(0, 15),
    z: uniform(0, 15),
    y: underground ? uniform(0, 64) : surface,
  };
}

export const oreRule = { places_block: "minecraft:iron_ore", may_replace: ["minecraft:stone"] };
export function featureBody(type: Template, target: string): Row {
  switch (type) {
    case "cave_carver":
    case "nether_cave_carver":
      return { fill_with: "minecraft:air", width_modifier: 0, skip_carve_chance: 15 };
    case "underwater_cave_carver":
      return {
        fill_with: "minecraft:water",
        width_modifier: 0,
        replace_air_with: "minecraft:flowing_water",
      };
    case "crevasse":
      return {
        max_width: 4,
        max_length: 16,
        min_footprint: 10,
        twistiness: 4,
        carve_depth: { range_min: 6, range_max: 10 },
        fill_depth: { range_min: 4, range_max: 6 },
        surface_block: "minecraft:ice",
        fill_block: "minecraft:water",
      };
    case "fossil":
      return { ore_block: "minecraft:coal_ore", max_empty_corners: 4 };
    case "geode":
      return {
        filler: "minecraft:air",
        inner_layer: "minecraft:amethyst_block",
        alternate_inner_layer: "minecraft:budding_amethyst",
        middle_layer: "minecraft:calcite",
        outer_layer: "minecraft:smooth_basalt",
        inner_placements: ["minecraft:amethyst_cluster"],
        min_outer_wall_distance: 4,
        max_outer_wall_distance: 7,
        min_distribution_points: 3,
        max_distribution_points: 5,
        min_point_offset: 1,
        max_point_offset: 3,
        max_radius: 16,
        crack_point_offset: 2,
        generate_crack_chance: 0.95,
        base_crack_size: 2,
        noise_multiplier: 0.025,
        use_potential_placements_chance: 0.35,
        use_alternate_layer0_chance: 0.083,
        placements_require_layer0_alternate: true,
        invalid_blocks_threshold: 1,
      };
    case "height_difference_filter":
      return {
        places_feature: target,
        search_radius: 5,
        min_required_upward_height_diff: 4,
        max_allowed_downward_height_diff: 2,
      };
    case "horizontal_tree_decoration":
      return {
        places_block: "minecraft:shelf_mushroom",
        allow_adjacent: false,
        bark_side_only: true,
      };
    case "multiface":
      return {
        places_block: "minecraft:glow_lichen",
        search_range: 32,
        can_place_on_floor: true,
        can_place_on_ceiling: true,
        can_place_on_wall: true,
        chance_of_spreading: 0.5,
        can_place_on: ["minecraft:stone"],
      };
    case "multi_block":
      return {
        places_block: target,
        enforce_placement_rules: true,
        randomize_rotation: false,
        may_replace: ["minecraft:air"],
      };
    case "multipart_block_column":
      return {
        tip_block: "minecraft:red_wool",
        frustum_block: "minecraft:yellow_wool",
        middle_block: "minecraft:green_wool",
        base_block: "minecraft:oak_planks",
        height_range: { range_min: 4, range_max: 9 },
        direction: "UP",
      };
    case "partially_exposed_blob":
      return {
        places_block: "minecraft:magma",
        placement_radius_around_floor: 1,
        placement_probability_per_valid_position: 0.5,
        exposed_face: "up",
      };
    case "search":
      return {
        places_feature: target,
        search_volume: { min: [-3, -3, -3], max: [3, 3, 3] },
        search_axis: "-y",
        required_successes: 1,
      };
    case "snap_to_surface":
      return { feature_to_snap: target, search_range: 12, surface: "floor" };
    case "surface_relative_threshold":
      return { feature_to_place: target, minimum_distance_below_surface: 2 };
    case "single_block":
      return {
        places_block: "minecraft:pumpkin",
        may_replace: ["minecraft:air"],
        enforce_placement_rules: true,
        enforce_survivability_rules: true,
        randomize_rotation: false,
      };
    case "ore":
      return { count: 8, replace_rules: [oreRule] };
    case "tree":
      return {
        trunk: { trunk_block: "minecraft:oak_log", trunk_height: { range_min: 4, range_max: 6 } },
        random_spread_canopy: {
          canopy_height: 2,
          canopy_radius: 3,
          leaf_placement_attempts: 60,
          leaf_blocks: [["minecraft:oak_leaves", 1]],
        },
        base_block: ["minecraft:dirt"],
        may_grow_on: ["minecraft:grass_block", "minecraft:dirt"],
        may_replace: ["minecraft:air", "minecraft:oak_leaves"],
        may_grow_through: ["minecraft:air"],
      };
    case "growing_plant":
      return {
        growth_direction: "UP",
        height_distribution: [[{ range_min: 1, range_max: 3 }, 1]],
        body_blocks: [["minecraft:cactus", 1]],
        head_blocks: [["minecraft:cactus", 1]],
        allow_water: false,
      };
    case "vegetation_patch":
      return {
        vegetation_feature: target,
        ground_block: "minecraft:moss_block",
        replaceable_blocks: ["minecraft:dirt", "minecraft:grass_block", "minecraft:stone"],
        surface: "floor",
        depth: 1,
        vertical_range: 5,
        horizontal_radius: { range_min: 3, range_max: 5 },
        vegetation_chance: 0.3,
        extra_deep_block_chance: 0,
        extra_edge_column_chance: 0.5,
        waterlogged: false,
      };
    case "structure_template":
      return {
        structure_name: target,
        adjustment_radius: 4,
        facing_direction: "random",
        rotate_around_center: true,
        constraints: { grounded: {}, unburied: {} },
      };
    case "scatter":
      return {
        places_feature: target,
        project_input_to_floor: false,
        distribution: { iterations: 4, x: uniform(-3, 3), y: 0, z: uniform(-3, 3) },
      };
    case "aggregate":
    case "sequence":
      return { features: [target] };
    case "weighted_random":
      return { features: [[target, 1]] };
  }
}

export function newFeature(
  id: string,
  type: Template | "rule",
  target: string,
  underground: boolean,
  targetType?: string,
) {
  const format_version = type === "rule" ? "1.21.40" : TARGET_FORMAT_VERSION;
  const carver = targetType?.endsWith("cave_carver");
  if (type === "rule")
    return {
      format_version,
      "minecraft:feature_rules": {
        description: { identifier: id, places_feature: target },
        conditions: {
          placement_pass: carver
            ? "pregeneration_pass"
            : underground
              ? "underground_pass"
              : "surface_pass",
          "minecraft:biome_filter": [
            targetType === "nether_cave_carver" ? { ...biomeTest, value: "nether" } : biomeTest,
          ],
        },
        distribution: carver ? { iterations: 1, x: 0, y: 0, z: 0 } : distribution(underground),
      },
    };
  return {
    format_version,
    ["minecraft:" + type + "_feature"]: {
      description: { identifier: id },
      ...featureBody(type, target),
    },
  };
}

export function featureInfo(doc: Row | undefined, kind: FeatureKind) {
  const rule = kind === "feature_rules";
  const roots = Object.keys(doc ?? {}).filter((key) => key.startsWith("minecraft:"));
  const root = roots[0] ?? "";
  const type = root.replace(/^minecraft:/, "").replace(/_feature$/, "");
  const label = Object.hasOwn(templates, type) ? templates[type as Template][0] : type;
  const body = obj(doc?.[root]);
  const description = obj(body.description);
  const identifier = str(description.identifier);
  const target = str(description.places_feature);
  const children = Array.isArray(body.features)
    ? body.features.map((v) => str(Array.isArray(v) ? v[0] : v))
    : [];
  const targets = (
    rule
      ? [target]
      : [
          str(body.places_feature),
          str(body.vegetation_feature),
          str(body.feature_to_snap),
          str(body.feature_to_place),
          str(obj(body.fallen_trunk).log_decoration_feature),
          str(obj(body.poplar_trunk).log_decoration_feature),
          ...children,
        ]
  ).filter(Boolean);
  const pass = str(obj(body.conditions).placement_pass);
  const valid =
    !!identifier &&
    roots.length === 1 &&
    (rule
      ? root === "minecraft:feature_rules" &&
        (body.conditions === undefined || isRow(body.conditions))
      : root !== "minecraft:feature_rules");
  const detail = rule
    ? [passes[pass] || pass || "未设置阶段", target || "未指定地物"].join(" · ")
    : [label, ...targets, str(body.places_block), str(body.structure_name)]
        .filter(Boolean)
        .join(" · ");
  return { root, type, body, description, identifier, targets, valid, detail };
}

export function featureFiles(snapshot: VfsSnapshot) {
  return Object.keys(snapshot.files).flatMap((path) => {
    const kind = featurePaths.features(path)
      ? "features"
      : featurePaths.feature_rules(path)
        ? "feature_rules"
        : null;
    if (!kind) return [];
    const { identifier, targets, type } = featureInfo(readJson(snapshot, path), kind);
    return [{ path, kind, identifier, targets, type }] as const;
  });
}
