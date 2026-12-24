import { choice, definition, field, group, identifier, list } from "./packFields.js";

// https://bedrock.dev/docs/stable/Biomes and /Client%20Biomes
const terrain = {
  type: "minecraft:overworld", sea_floor_depth: 7, sea_floor_material: "minecraft:gravel",
  foundation_material: "minecraft:stone", mid_material: "minecraft:dirt",
  top_material: "minecraft:grass_block", sea_material: "minecraft:water",
};
const climate = { temperature: 0.8, downfall: 0.4, snow_accumulation: [0, 0.125] };
const replacement = { dimension: "minecraft:overworld", targets: ["plains"], amount: 0.2, noise_frequency_scale: 0.1 };
export const behaviorBiome = {
  "minecraft:climate": climate,
  "minecraft:surface_builder": { builder: terrain },
  "minecraft:tags": { tags: ["overworld"] },
  "minecraft:replace_biomes": { replacements: [replacement] },
};
export const clientBiome = {
  "minecraft:fog_appearance": { fog_identifier: "minecraft:fog_plains" },
  "minecraft:water_appearance": { surface_color: "#44AFF5" },
  "minecraft:sky_color": { sky_color: "#78A7FF" },
};
const range = (label: string, min: number, max: number) =>
  field(label, [min, max], { axes: ["最小", "最大"] });
const materials = {
  top_material: field("表层方块", terrain.top_material), mid_material: field("中层方块", terrain.mid_material),
  foundation_material: field("基础方块", terrain.foundation_material),
  sea_material: field("海洋方块", terrain.sea_material), sea_floor_material: field("海床方块", terrain.sea_floor_material),
};
const surface = group("地表构建器", { builder: terrain }, {
  builder: group("地表材料", terrain, {
    type: choice("构建方式", "minecraft:overworld", "minecraft:frozen_ocean", "minecraft:mesa", "minecraft:swamp", "minecraft:capped", "minecraft:the_end", "minecraft:noise_gradient"),
    ...materials, sea_floor_depth: field("海床深度", 7),
    max_puddle_depth_below_sea_level: field("水洼深度上限", 1),
    clay_material: field("黏土", "minecraft:clay"), hard_clay_material: field("陶瓦", "minecraft:hardened_clay"),
    bryce_pillars: field("生成岩柱", false), has_forest: field("生成森林", false),
    floor_materials: list("底部材料", field("方块", "minecraft:netherrack")),
    ceiling_materials: list("顶部材料", field("方块", "minecraft:netherrack")),
    beach_material: field("海滩材料", "minecraft:sand"),
  }),
});
const server = {
  "minecraft:climate": group("气候", climate, {
    temperature: field("温度", 0.8), downfall: field("降水量", 0.4), snow_accumulation: range("积雪范围", 0, 0.125),
  }),
  "minecraft:replace_biomes": group("替换原有群系", { replacements: [replacement] }, {
    replacements: list("替换规则", group("规则", replacement, {
      dimension: choice("维度", "minecraft:overworld", "minecraft:nether"),
      targets: list("目标群系", field("群系名称", "plains"), { hint: "使用不带命名空间的群系名称。" }),
      amount: field("替换比例（0–1）", 0.2), noise_frequency_scale: field("噪声频率缩放", 0.1),
    })),
  }),
  "minecraft:tags": group("群系标签", { tags: ["overworld"] }, { tags: list("标签", field("标签", "overworld")) }),
  "minecraft:surface_builder": surface,
  "minecraft:subsurface_builder": { ...surface, label: "地下构建器" },
  "minecraft:surface_material_adjustments": group("地表材料调整", { adjustments: [] }, {
    adjustments: list("调整规则", group("规则", { materials: { top_material: terrain.top_material } }, {
      materials: group("材料", {}, materials), height_range: range("高度", 0, 128),
      noise_range: range("噪声", -1, 1), noise_frequency_scale: field("噪声频率缩放", 1),
    })),
  }),
  "minecraft:overworld_height": group("主世界高度", { noise_type: "lowlands" }, {
    noise_type: choice("高度预设", "default", "default_mutated", "river", "ocean", "deep_ocean", "lowlands", "taiga", "mountains", "highlands", "extreme", "less_extreme", "beach", "stone_beach", "mushroom", "swamp"),
    noise_params: field("噪声参数", [0.1, 0.2], { axes: ["深度", "比例"] }),
  }),
  "minecraft:multinoise_generation_rules": group("多噪声生成规则", { weight: 1 }, {
    target_temperature: field("目标温度", 0), target_humidity: field("目标湿度", 0),
    target_altitude: field("目标高度", 0), target_weirdness: field("目标奇异度", 0), weight: field("权重", 1),
  }),
  "minecraft:overworld_generation_rules": group("主世界生成规则", {}, {
    generate_for_climates: list("气候分布", field("气候与权重", ["medium", 1], { axes: ["气候", "权重"] })),
    hills_transformation: field("丘陵", "forest_hills"), mutate_transformation: field("变种", "sunflower_plains"),
    river_transformation: field("河流", "river"), shore_transformation: field("海岸", "beach"),
  }),
  "minecraft:creature_spawn_probability": group("生物生成概率", { probability: 0.1 }, { probability: field("概率", 0.1) }),
  "minecraft:humidity": group("湿度", { is_humid: true }, { is_humid: field("潮湿", true) }),
  "minecraft:partially_frozen": field("部分冻结", {}),
  "minecraft:village_type": group("村庄类型", { type: "default" }, { type: choice("外观", "default", "desert", "ice", "savanna", "taiga") }),
  "minecraft:map_tints": group("地图着色", {}, {
    foliage: field("树叶颜色", "#66AA44"), grass: field("草地着色", { type: "tint", tint: "#77AA44" }),
  }),
  "minecraft:mountain_parameters": group("山地参数", {}, {
    steep_material_adjustment: field("陡坡材料", { material: "minecraft:stone", north_slopes: true }),
    top_slide: field("顶部滑移", { enabled: true }),
  }),
};

const asset = (label: string, key: string, value: string) =>
  group(label, { [key]: value }, { [key]: field("资源标识符", value) });
const ambient = (label: string, chance = false) =>
  group(label, chance ? { asset: "", chance: 0.01 } : { asset: "" }, {
    asset: field("声音事件", "", { suggest: "sounds" }),
    ...(chance ? { chance: field("播放概率", 0.01) } : {}),
  });
const client = {
  "minecraft:fog_appearance": asset("雾效", "fog_identifier", "minecraft:fog_plains"),
  "minecraft:water_appearance": group("水面外观", clientBiome["minecraft:water_appearance"], {
    surface_color: field("水面颜色", "#44AFF5"), surface_opacity: field("不透明度", 1),
  }),
  "minecraft:sky_color": group("天空", { sky_color: "#78A7FF" }, { sky_color: field("天空颜色", "#78A7FF") }),
  "minecraft:grass_appearance": group("草地外观", { color: "#77AA44" }, {
    color: field("草地颜色", "#77AA44"), grass_is_shaded: field("草地阴影", true),
  }),
  "minecraft:foliage_appearance": group("树叶外观", { color: "#66AA44" }, { color: field("树叶颜色", "#66AA44") }),
  "minecraft:dry_foliage_color": group("干叶外观", { color: "#AA8844" }, { color: field("干叶颜色", "#AA8844") }),
  "minecraft:ambient_sounds": group("环境音", {}, {
    addition: ambient("随机音效", true), loop: ambient("循环音效"), mood: ambient("氛围音效"),
    underwater_addition: ambient("水下随机音效", true), underwater_loop: ambient("水下循环"), underwater_mood: ambient("水下氛围"),
  }),
  "minecraft:biome_music": group("群系音乐", {}, {
    music_definition: field("音乐定义", ""), underwater_music: field("水下播放", false), volume_multiplier: field("音量倍率", 1),
  }),
  "minecraft:precipitation": group("环境粒子密度", {}, {
    ash: field("灰烬", 0), blue_spores: field("蓝色孢子", 0), red_spores: field("红色孢子", 0), white_ash: field("白灰", 0),
  }),
  "minecraft:atmosphere_identifier": asset("大气", "atmosphere_identifier", "minecraft:default_atmospherics"),
  "minecraft:color_grading_identifier": asset("颜色分级", "color_grading_identifier", "minecraft:default_color_grading"),
  "minecraft:cubemap_identifier": asset("立方体贴图", "cubemap_identifier", "minecraft:default_cubemap"),
  "minecraft:lighting_identifier": asset("光照", "lighting_identifier", "minecraft:default_lighting"),
  "minecraft:water_identifier": asset("水体", "water_identifier", "minecraft:default_water"),
};
export function biomeFields(rp: boolean) {
  return definition(rp ? "minecraft:client_biome" : "minecraft:biome", group(rp ? "客户端群系" : "行为群系", {}, {
    description: group("基本信息", { identifier: "" }, {
      identifier: { ...identifier, suggest: "biomes", hint: "行为包和资源包通过同一个群系 ID 关联。" },
    }, { required: true }),
    components: group("群系组件", {}, rp ? client : server, { required: true }),
  }));
}
