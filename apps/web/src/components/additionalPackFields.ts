import { resourceFields, clips } from "./resourceFields.js";
import { worldFields, worldRoots } from "./worldgenFields.js";
import { choice, definition, field, group, list, map } from "./packFields.js";

const learn =
  "https://learn.microsoft.com/en-us/minecraft/creator/documents/comprehensivepackcontents";
const reference = "https://learn.microsoft.com/en-us/minecraft/creator/";
export const additionalPackDocs: Record<string, string> = {
  item_catalog:
    reference + "documents/craftingitemcatalogdocumentation?view=minecraft-bedrock-stable",
  dialogue: reference + "documents/npcdialogue?view=minecraft-bedrock-stable",
  cameras: reference + "documents/camerasystem/camerapresetfree?view=minecraft-bedrock-stable",
  voxel_shapes: reference + "documents/voxelshapes",
  dimensions: reference + "reference/content/dimensionreference/examples/dimensionlist",
  aim_categories: reference + "documents/camerasystem/aimassistpresets",
  aim_presets: reference + "documents/camerasystem/aimassistpresets",
  jigsaw: reference + "documents/structures/jigsawtutorial",
  pools: reference + "documents/structures/jigsawtutorial",
  processors: reference + "documents/structures/jigsawtutorial",
  structure_sets: reference + "documents/structures/jigsawtutorial",
  sound_events: reference + "documents/addcustomsounds",
  manifests: reference + "reference/content/addonsreference/examples/addonmanifest",
  materials: "https://wiki.bedrock.dev/visuals/materials",
  music:
    "https://github.com/Mojang/bedrock-samples/blob/main/resource_pack/sounds/music_definitions.json",
  fogs: reference + "documents/foginresourcepacks?view=minecraft-bedrock-stable",
  atmospherics: "https://github.com/Mojang/bedrock-samples/tree/main/resource_pack/atmospherics",
  lighting: "https://github.com/Mojang/bedrock-samples/tree/main/resource_pack/lighting",
  color_grading: "https://github.com/Mojang/bedrock-samples/tree/main/resource_pack/color_grading",
  water_settings: "https://github.com/Mojang/bedrock-samples/tree/main/resource_pack/water",
  texture_atlases: reference + "documents/addcustomdieblock?view=minecraft-bedrock-stable",
  block_sounds: reference + "documents/addcustomsounds?view=minecraft-bedrock-stable",
  ui_definitions: learn,
  ticks: reference + "documents/tickjsonintroduction?view=minecraft-bedrock-stable",
  block_culling: reference + "documents/customblockoversized?view=minecraft-bedrock-stable",
  client_entities: reference + "documents/introductiontoaddentity?view=minecraft-bedrock-stable",
  animations: reference + "documents/animations/animationsoverview?view=minecraft-bedrock-stable",
  geometries: reference + "documents/entitymodelingandanimation?view=minecraft-bedrock-stable",
  legacy_biomes:
    reference +
    "reference/content/clientbiomesreference/examples/clientbiomesoverview?view=minecraft-bedrock-stable",
  ui_documents: "https://wiki.bedrock.dev/json-ui/json-ui-intro",
  texture_sets: "https://bedrock.dev/docs/stable/Texture%20Sets",
  flipbooks: learn,
  texture_list: learn,
};
const identifier = field("标识符", "", { required: true });
const rgb = field("颜色", "#FFFFFF");
const vector = (label: string, value: unknown[]) => field(label, value, { axes: ["X", "Y", "Z"] });
const description = group("基本信息", { identifier: "" }, { identifier });
const fog = {
  distance: {
    air: { fog_start: 0, fog_end: 1, fog_color: "#C0D8FF", render_distance_type: "render" },
  },
};
const fogFields = {
  distance: group(
    "距离雾效",
    {},
    {
      air: group(
        "空气",
        { fog_start: 0, fog_end: 1, fog_color: "#C0D8FF", render_distance_type: "render" },
        {
          fog_start: field("起始距离", 0),
          fog_end: field("结束距离", 64),
          fog_color: rgb,
          render_distance_type: choice("距离模式", "render", "fixed"),
          transition_fog: group(
            "过渡雾",
            {},
            {
              fog_start: field("过渡起始", 0),
              fog_end: field("过渡结束", 64),
              fog_color: rgb,
            },
          ),
        },
      ),
      weather: group(
        "天气",
        {},
        {
          fog_start: field("起始距离", 0),
          fog_end: field("结束距离", 64),
          fog_color: rgb,
          render_distance_type: choice("距离模式", "render", "fixed"),
        },
      ),
      water: group(
        "水下",
        {},
        {
          fog_start: field("起始距离", 0),
          fog_end: field("结束距离", 32),
          fog_color: rgb,
          render_distance_type: choice("距离模式", "render", "fixed"),
        },
      ),
      lava: group(
        "熔岩",
        {},
        { fog_start: field("起始距离", 0), fog_end: field("结束距离", 8), fog_color: rgb },
      ),
      lava_resistance: group(
        "抗火熔岩",
        {},
        { fog_start: field("起始距离", 0), fog_end: field("结束距离", 8), fog_color: rgb },
      ),
      powder_snow: group(
        "细雪",
        {},
        { fog_start: field("起始距离", 0), fog_end: field("结束距离", 8), fog_color: rgb },
      ),
    },
  ),
};
const atmosphereFields = {
  horizon_blend_stops: group(
    "地平线渐变节点",
    {},
    {
      min: map("最小值", field("插值值", 0)),
      start: map("开始", field("插值值", 0)),
      mie_start: map("米氏散射开始", field("插值值", 0)),
      max: map("最大值", field("插值值", 0)),
    },
  ),
  rayleigh_strength: map("瑞利散射", field("强度", 0)),
  sun_mie_strength: map("太阳米氏散射", field("强度", 0)),
  moon_mie_strength: map("月亮米氏散射", field("强度", 0)),
  sun_glare_shape: map("太阳眩光", field("强度", 0)),
  sky_zenith_color: map("天顶颜色", field("颜色", [255, 255, 255])),
  sky_horizon_color: map("地平线颜色", field("颜色", [255, 255, 255])),
};
const lightingFields = {
  directional_lights: group(
    "方向光",
    {},
    {
      sun: group(
        "太阳",
        {},
        {
          illuminance: map("照度曲线", field("照度", 1)),
          color: map("颜色曲线", field("颜色", [255, 255, 255])),
        },
      ),
      moon: group(
        "月亮",
        {},
        {
          illuminance: map("照度曲线", field("照度", 1)),
          color: map("颜色曲线", field("颜色", [255, 255, 255])),
        },
      ),
    },
  ),
  emissive: group("自发光", {}, { desaturation: field("去饱和", 0) }),
  ambient: group(
    "环境光",
    { color: "#FFFFFF", illuminance: 0.02 },
    { color: rgb, illuminance: field("照度", 0.02) },
  ),
  sky: group("天空光", { intensity: 1 }, { intensity: field("强度", 1) }),
};
const grade = (label: string) =>
  group(
    label,
    {},
    {
      contrast: vector("对比度", [1, 1, 1]),
      gain: vector("增益", [1, 1, 1]),
      gamma: vector("伽马", [2.2, 2.2, 2.2]),
      offset: vector("偏移", [0, 0, 0]),
      saturation: vector("饱和度", [1, 1, 1]),
    },
  );
const gradingFields = {
  color_grading: group(
    "颜色分级",
    {},
    {
      shadows: grade("阴影"),
      midtones: grade("中间调"),
      highlights: grade("高光"),
      temperature: group(
        "色温",
        {},
        {
          enabled: field("启用", false),
          temperature: field("色温", 6500),
          type: choice("模式", "color_temperature", "white_balance"),
        },
      ),
    },
  ),
};
const waterFields = {
  particle_concentrations: group(
    "水体颗粒浓度",
    {},
    {
      chlorophyll: field("叶绿素", 0),
      suspended_sediment: field("悬浮沉积物", 0),
      cdom: field("有色溶解有机物", 0),
    },
  ),
  caustics: group(
    "焦散",
    { enabled: true, frame_length: 0.09, scale: 0.5, power: 1 },
    {
      enabled: field("启用", true),
      frame_length: field("帧时长", 0.09),
      scale: field("缩放", 0.5),
      power: field("强度", 1),
    },
  ),
  waves: group(
    "波浪",
    { enabled: false, frequency: 1, octaves: 8, depth: 1, speed: 2, shape: 1.5 },
    {
      enabled: field("启用", false),
      frequency: field("频率", 1),
      octaves: field("倍频数", 8),
      depth: field("深度", 1),
      speed: field("速度", 2),
      shape: field("形状", 1.5),
      pull: field("牵引", 0.38),
      mix: field("混合", 0.2),
      frequency_scaling: field("频率缩放", 1.2),
      speed_scaling: field("速度缩放", 1.03),
    },
  ),
};
const geometryBone = group(
  "骨骼",
  { name: "root", pivot: [0, 0, 0], cubes: [] },
  {
    name: field("骨骼名称", "root"),
    parent: field("父骨骼", "", { suggest: "bones" }),
    pivot: field("旋转中心", [0, 0, 0]),
    rotation: field("初始旋转", [0, 0, 0]),
    mirror: field("镜像", false),
    inflate: field("膨胀", 0),
    cubes: list(
      "立方体",
      group(
        "立方体",
        { origin: [0, 0, 0], size: [1, 1, 1], uv: [0, 0] },
        {
          origin: field("起点", [0, 0, 0]),
          size: field("尺寸", [1, 1, 1]),
          pivot: field("旋转中心", [0, 0, 0]),
          rotation: field("旋转", [0, 0, 0]),
          inflate: field("膨胀", 0),
          mirror: field("镜像", false),
          uv: field("UV", [0, 0], {
            variants: { 单一UV: [0, 0], 六面UV: { north: { uv: [0, 0], uv_size: [1, 1] } } },
          }),
        },
      ),
    ),
  },
);
const cameraPresetFields = group(
  "相机预设",
  {},
  {
    identifier,
    inherit_from: field("继承预设", "minecraft:free"),
    pos_x: field("位置 X", 0),
    pos_y: field("位置 Y", 0),
    pos_z: field("位置 Z", 0),
    rot_x: field("旋转 X", 0),
    rot_y: field("旋转 Y", 0),
    fov: field("视野角度", 70),
    view_offset: field("视图偏移", [0, 0]),
    entity_offset: field("实体偏移", [0, 0, 0]),
    radius: field("跟随半径", 0),
    stiffness: field("跟随刚度", 0.5),
    starting_rot_x: field("起始俯仰角", 0),
    starting_rot_y: field("起始水平角", 0),
    aim_assist: group(
      "辅助瞄准",
      { preset: "", target_mode: "distance", angle: [30, 30], distance: 10 },
      {
        preset: field("预设", ""),
        target_mode: choice("目标模式", "distance", "angle"),
        angle: field("角度", [30, 30]),
        distance: field("距离", 10),
      },
    ),
    player_effects: field("应用玩家效果", true),
    align_target_and_camera_forward: field("对齐目标方向", false),
  },
);

export function additionalPackFields(
  kind: string,
  client: boolean,
  root: string,
): ReturnType<typeof definition> {
  if (Object.hasOwn(worldRoots, kind)) return worldFields(kind as keyof typeof worldRoots, root);
  if (kind === "animations") return clips(client);
  if (resourceFields[kind]) return resourceFields[kind]!;
  switch (kind) {
    case "item_catalog":
      return definition(
        "minecraft:crafting_items_catalog",
        group(
          "创造物品目录",
          {},
          {
            categories: list(
              "分类",
              group(
                "分类",
                { category_name: "construction", groups: [] },
                {
                  category_name: choice("类别", "construction", "nature", "equipment", "items"),
                  groups: list(
                    "分组",
                    group(
                      "物品分组",
                      { items: [] },
                      {
                        group_identifier: group(
                          "分组",
                          { name: "" },
                          {
                            icon: field("图标物品 ID", "", { suggest: "items" }),
                            name: field("分组名称", ""),
                          },
                        ),
                        items: list("物品 ID", field("物品 ID", "", { suggest: "items" })),
                      },
                    ),
                  ),
                },
              ),
            ),
          },
        ),
      );
    case "dialogue":
      return definition(
        "minecraft:npc_dialogue",
        group(
          "NPC 对话场景",
          {},
          {
            scenes: list(
              "场景",
              group(
                "场景",
                { scene_tag: "", npc_name: "", text: "", buttons: [] },
                {
                  scene_tag: field("场景标记", ""),
                  npc_name: field("NPC 名称", ""),
                  text: field("对话内容", ""),
                  on_open_commands: list("打开时命令", field("命令", "")),
                  on_close_commands: list("关闭时命令", field("命令", "")),
                  buttons: list(
                    "按钮",
                    group(
                      "对话按钮",
                      { name: "", commands: [] },
                      {
                        name: field("按钮文字", ""),
                        commands: list("命令", field("命令", "")),
                      },
                    ),
                  ),
                },
              ),
            ),
          },
        ),
      );
    case "cameras":
      return definition("minecraft:camera_preset", cameraPresetFields);
    case "voxel_shapes":
      return definition(
        "minecraft:voxel_shape",
        group(
          "体素形状",
          { shape: { boxes: [{ min: [0, 0, 0], max: [16, 16, 16] }] } },
          {
            description,
            shape: group(
              "形状",
              {},
              {
                boxes: list(
                  "碰撞盒",
                  group(
                    "盒子",
                    { min: [0, 0, 0], max: [16, 16, 16] },
                    {
                      min: vector("最小坐标", [0, 0, 0]),
                      max: vector("最大坐标", [16, 16, 16]),
                    },
                  ),
                ),
              },
            ),
          },
        ),
      );
    case "fogs":
      return group(
        "文件",
        {
          format_version: "1.16.100",
          "minecraft:fog_settings": { description: { identifier: "" }, ...fog },
        },
        {
          format_version: field("格式版本", "1.16.100"),
          "minecraft:fog_settings": group("雾设置", fog, { description, ...fogFields }),
        },
      );
    case "atmospherics":
      return group(
        "文件",
        {
          format_version: "1.21.40",
          "minecraft:atmosphere_settings": { description: { identifier: "" } },
        },
        {
          format_version: field("格式版本", "1.21.40"),
          "minecraft:atmosphere_settings": group(
            "大气设置",
            {},
            { description, ...atmosphereFields },
          ),
        },
      );
    case "lighting":
      return group(
        "文件",
        {
          format_version: "1.21.70",
          "minecraft:lighting_settings": { description: { identifier: "" } },
        },
        {
          format_version: field("格式版本", "1.21.70"),
          "minecraft:lighting_settings": group("光照设置", {}, { description, ...lightingFields }),
        },
      );
    case "color_grading":
      return group(
        "文件",
        {
          format_version: "1.21.90",
          "minecraft:color_grading_settings": { description: { identifier: "" } },
        },
        {
          format_version: field("格式版本", "1.21.90"),
          "minecraft:color_grading_settings": group(
            "颜色分级设置",
            {},
            { description, ...gradingFields },
          ),
        },
      );
    case "water_settings":
      return group(
        "文件",
        {
          format_version: "1.21.120",
          "minecraft:water_settings": { description: { identifier: "" } },
        },
        {
          format_version: field("格式版本", "1.21.120"),
          "minecraft:water_settings": group("水体设置", {}, { description, ...waterFields }),
        },
      );
    case "block_sounds":
      return map(
        "方块视觉与声音映射",
        group(
          "方块映射",
          { textures: "", sound: "stone" },
          {
            textures: field("贴图映射", "", {
              variants: {
                单贴图: "stone",
                六面: {
                  up: "stone",
                  down: "stone",
                  north: "stone",
                  south: "stone",
                  east: "stone",
                  west: "stone",
                },
              },
            }),
            sound: field("方块声音", "stone"),
          },
        ),
      );
    case "ui_definitions":
      return group(
        "UI 注册表",
        { ui_defs: [] },
        {
          ui_defs: list(
            "UI 文件",
            field("UI JSON 路径", "ui/example.json", { suggest: "screens" }),
          ),
        },
      );
    case "ticks":
      return group(
        "函数刻执行",
        { values: [] },
        { values: list("每刻运行函数", field("函数名称", "", { suggest: "functions" })) },
      );
    case "block_culling":
      return definition(
        "minecraft:block_culling_rules",
        group(
          "方块剔除规则",
          {},
          {
            description,
            rules: list(
              "剔除规则",
              group(
                "规则",
                { geometry_part: { bone: "root", cube: 0, face: "north" }, direction: "north" },
                {
                  geometry_part: group(
                    "模型部件",
                    { bone: "root" },
                    {
                      bone: field("骨骼名", "root"),
                      cube: field("立方体索引", 0),
                      face: choice("剔除面", "north", "south", "east", "west", "up", "down"),
                    },
                  ),
                  direction: choice("相邻方块方向", "north", "south", "east", "west", "up", "down"),
                },
              ),
            ),
          },
        ),
      );
    case "client_entities":
      return definition(
        "minecraft:client_entity",
        group(
          "客户端实体",
          {},
          {
            description: group(
              "客户端实体定义",
              {},
              {
                identifier,
                materials: map("材质", field("材质", "entity_alphatest")),
                textures: map("贴图", field("贴图路径", "", { suggest: "textures" })),
                geometry: map("几何模型", field("模型 ID", "", { suggest: "geometry" })),
                animations: map("动画定义", field("动画 ID", "", { suggest: "animations" })),
                scripts: group(
                  "客户端脚本",
                  {},
                  {
                    initialize: list("初始化", field("表达式", "")),
                    pre_animation: list("动画前执行", field("表达式", "")),
                    animate: list("触发动画", field("动画别名", "")),
                    scale: field("实体缩放", 1),
                    parent_setup: field("父级初始化", ""),
                  },
                ),
                render_controllers: list(
                  "渲染控制器",
                  field("控制器 ID", "", { suggest: "render" }),
                ),
                particle_effects: map("粒子效果", field("粒子 ID", "", { suggest: "particles" })),
                sound_effects: map("声音效果", field("声音事件", "", { suggest: "sounds" })),
                spawn_egg: group(
                  "刷怪蛋",
                  {},
                  {
                    base_color: field("底色", "#FFFFFF"),
                    overlay_color: field("覆盖色", "#FFFFFF"),
                  },
                ),
              },
            ),
          },
        ),
      );
    case "geometries":
      return group(
        "几何模型文件",
        { format_version: "1.12.0", "minecraft:geometry": [] },
        {
          format_version: field("格式版本", "1.12.0"),
          "minecraft:geometry": list(
            "几何模型",
            group(
              "几何模型",
              {
                description: {
                  identifier: "geometry.example",
                  texture_width: 64,
                  texture_height: 64,
                },
                bones: [],
              },
              {
                description: group(
                  "模型尺寸",
                  {},
                  {
                    identifier: field("几何 ID", "geometry.example", { suggest: "geometry" }),
                    texture_width: field("贴图宽度", 64),
                    texture_height: field("贴图高度", 64),
                    visible_bounds_width: field("可见范围宽度", 2),
                    visible_bounds_height: field("可见范围高度", 2),
                    visible_bounds_offset: field("可见范围偏移", [0, 1, 0]),
                  },
                ),
                bones: list("骨骼", geometryBone),
              },
            ),
          ),
        },
      );
    case "legacy_biomes":
      return group(
        "旧版客户端群系映射",
        { biomes: {} },
        {
          biomes: map(
            "群系外观",
            group(
              "外观配置",
              {},
              {
                water_surface_color: rgb,
                water_surface_transparency: field("水面透明度", 0.65),
                fog_identifier: field("雾 ID", "minecraft:fog_default"),
                remove_all_prior_fog: field("移除已有雾效", false),
                inherit_from_prior_fog: field("继承已有雾效", false),
              },
            ),
          ),
        },
      );

    case "texture_sets":
      return definition(
        "minecraft:texture_set",
        group(
          "PBR 贴图材质",
          {},
          {
            color: field("颜色贴图", "", {
              axes: ["R", "G", "B", "A"],
              variants: { 贴图: "", RGBA: [255, 255, 255, 255] },
            }),
            metalness_emissive_roughness: field("金属度 / 自发光 / 粗糙度", [0, 0, 255], {
              axes: ["M", "E", "R"],
              variants: { 贴图: "", 数值: [0, 0, 255] },
              exclusive: "材质通道",
            }),
            metalness_emissive_roughness_subsurface: field(
              "金属 / 发光 / 粗糙 / 次表面",
              [0, 0, 255, 0],
              {
                axes: ["M", "E", "R", "S"],
                exclusive: "材质通道",
                variants: { 贴图: "", 数值: [0, 0, 255, 0] },
              },
            ),
            normal: field("法线贴图", "", { exclusive: "法线或高度图" }),
            heightmap: field("高度图", "", { exclusive: "法线或高度图" }),
          },
        ),
      );
    case "flipbooks":
      return group(
        "动态贴图帧",
        { __array: [] },
        {
          __array: list(
            "动态贴图",
            group(
              "动态图块",
              { flipbook_texture: "", atlas_tile: "", ticks_per_frame: 1 },
              {
                flipbook_texture: field("贴图路径", "", { suggest: "textures" }),
                atlas_tile: field("图集帧名", ""),
                ticks_per_frame: field("每帧刻数", 1),
                replicate: field("重复次数", 1),
                frames: list("动画帧", field("帧", 0)),
              },
            ),
          ),
        },
      );
    case "texture_list":
      return group(
        "贴图清单",
        { __array: [] },
        {
          __array: list("贴图路径", field("贴图路径", "", { suggest: "textures" })),
        },
      );
    default:
      throw new Error("未注册的包类型 " + kind);
  }
}

export function additionalRoot(kind: string) {
  return (
    {
      ...worldRoots,
      client_items: "minecraft:item",
      item_catalog: "minecraft:crafting_items_catalog",
      dialogue: "minecraft:npc_dialogue",
      cameras: "minecraft:camera_preset",
      voxel_shapes: "minecraft:voxel_shape",
      fogs: "minecraft:fog_settings",
      atmospherics: "minecraft:atmosphere_settings",
      lighting: "minecraft:lighting_settings",
      color_grading: "minecraft:color_grading_settings",
      water_settings: "minecraft:water_settings",
      block_culling: "minecraft:block_culling_rules",
      client_entities: "minecraft:client_entity",
      animations: "animations",
      geometries: "minecraft:geometry",
      texture_sets: "minecraft:texture_set",
    } as Record<string, string>
  )[kind];
}
