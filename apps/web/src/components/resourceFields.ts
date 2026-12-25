import { generateUuid } from "@mc-studio/bedrock";
import { choice, field, group, list, map, type FieldSpec } from "./packFields.js";

const range = (label: string) =>
  field(label, 1, { axes: ["最小", "最大"], variants: { 固定: 1, 范围: [0.8, 1.2] } });
const sound = field("声音事件", "", { suggest: "sounds" });
const binding = group(
  "事件",
  { sound: "" },
  { sound, volume: range("音量"), pitch: range("音调") },
  {
    variants: { 简写: "", 事件参数: { sound: "" } },
    suggest: "sounds",
  },
);
const emitter = group(
  "声音配置",
  { events: {} },
  {
    events: map("事件映射", binding),
    volume: range("音量"),
    pitch: range("音调"),
  },
);
const version = field("版本", [1, 0, 0], { axes: ["主版本", "次版本", "修订"] });
const uuid = field("UUID", "", { generate: generateUuid });
const text = (label: string) => field(label, "");
const strings = (label: string) => list(label, text("值"));
const point = (label: string) => field(label, [0, 0], { axes: ["X", "Y"] });
const control = group(
  "控件",
  { type: "panel" },
  {
    type: choice(
      "控件类型",
      "panel",
      "label",
      "image",
      "button",
      "stack_panel",
      "grid",
      "edit_box",
      "toggle",
      "slider",
      "scroll_view",
      "custom",
      "screen",
    ),
    text: text("显示文字"),
    texture: field("图片", "", { suggest: "textures" }),
    size: field("尺寸", ["100%", "100%"], { axes: ["宽", "高"] }),
    offset: point("偏移"),
    anchor_from: field("父控件锚点", "center"),
    anchor_to: field("自身锚点", "center"),
    orientation: choice("排列方向", "vertical", "horizontal"),
    visible: field("可见", true),
    enabled: field("启用", true),
    layer: field("层级", 0),
    alpha: field("透明度", 1),
    color: field("颜色", [1, 1, 1], { axes: ["红", "绿", "蓝"] }),
    font_size: choice("字号", "normal", "small", "large", "extra_large"),
    bindings: list("数据绑定", field("绑定", { binding_name: "#text" })),
    modifications: list(
      "修改规则",
      field("规则", { array_name: "controls", operation: "insert_front", value: [] }),
    ),
  },
);
control.fields!.controls = list(
  "子控件",
  map("命名控件", control, { initial: { child: { type: "panel" } } }),
);
const texture = field("贴图路径", "textures/items/example", { suggest: "textures" });
const atlasEntry = group(
  "贴图条目",
  { textures: texture.initial },
  {
    textures: {
      ...texture,
      variants: { 单张: texture.initial, 多张: [texture.initial] },
      item: texture,
    },
  },
);
const axis = (label: string, init: number) =>
  field(label, [init, init, init], {
    axes: ["X", "Y", "Z"],
    item: field("值", init, { molang: true }),
  });
const frame = group(
  "关键帧",
  { post: [0, 0, 0] },
  {
    pre: axis("进入值", 0),
    post: axis("离开值", 0),
    lerp_mode: choice("插值", "linear", "catmullrom"),
  },
  {
    axes: ["X", "Y", "Z"],
    item: field("分量", 0, { molang: true }),
    variants: { 向量: [0, 0, 0], 插值: { post: [0, 0, 0] } },
  },
);
const track = (label: string, init: number) => {
  const v = axis(label, init);
  return {
    ...v,
    entry: frame,
    variants: { 向量: v.initial, 时间轴: { "0.0": v.initial }, 表达式: "1.0" },
  };
};
const effect = group(
  "粒子",
  { effect: "" },
  {
    effect: text("粒子别名"),
    locator: text("定位点"),
    pre_effect_script: text("播放前脚本"),
    bind_to_actor: field("跟随实体", true),
  },
);
const timeline = field("命令或表达式", "", {
  variants: { 单条: "", 多条: [""] },
  item: text("命令或表达式"),
});
export function clips(client: boolean) {
  return group(
    "动画文件",
    {},
    {
      format_version: field("格式版本", "1.8.0"),
      animations: map(
        client ? "骨骼动画" : "行为动画",
        group(
          "动画片段",
          { animation_length: 1, timeline: {} },
          {
            loop: field("循环模式", false, {
              variants: { 不循环: false, 循环: true, 保持末帧: "hold_on_last_frame" },
            }),
            animation_length: field("时长（秒）", 1),
            start_delay: field("启动延迟", 0, { molang: true }),
            loop_delay: field("循环间隔", 0, { molang: true }),
            anim_time_update: text("时间表达式"),
            timeline: map(client ? "Molang 时间轴（秒）" : "命令与事件时间轴（秒）", timeline),
            ...(client
              ? {
                  bones: map(
                    "骨骼轨道",
                    group(
                      "轨道",
                      {},
                      {
                        rotation: track("旋转", 0),
                        position: track("位移", 0),
                        scale: track("缩放", 1),
                      },
                    ),
                  ),
                  blend_weight: field("混合权重", 1, { molang: true }),
                  override_previous_animation: field("覆盖上一段", false),
                  particle_effects: map("粒子时间轴（秒）", { ...effect, item: effect }),
                  sound_effects: map(
                    "声音时间轴（秒）",
                    group("声音", { effect: "" }, { effect: text("声音别名") }),
                  ),
                }
              : {}),
          },
        ),
        { prefix: "animation.", required: true },
      ),
    },
  );
}

export const resourceFields: Record<string, FieldSpec> = {
  materials: group(
    "材质文件",
    {},
    {
      materials: group(
        "材质与继承",
        { version: "1.0.0" },
        { version: field("版本", "1.0.0") },
        {
          entry: group(
            "材质",
            {},
            {
              states: strings("渲染状态"),
              "+states": strings("增加状态"),
              "-states": strings("移除状态"),
              defines: strings("宏定义"),
              "+defines": strings("添加宏"),
              "-defines": strings("移除宏"),
              vertexShader: text("顶点着色器"),
              fragmentShader: text("片元着色器"),
              vertexFields: list("顶点字段", field("属性", { field: "Position" })),
              blendSrc: text("源混合因子"),
              blendDst: text("目标混合因子"),
              samplerStates: list(
                "采样器",
                field("采样设置", { samplerIndex: 0, textureFilter: "Point" }),
              ),
              variants: list("变体", field("材质变体", {})),
            },
          ),
        },
      ),
    },
  ),
  manifests: group(
    "包清单",
    {},
    {
      format_version: field("清单格式", 2, { required: true }),
      header: group(
        "包信息",
        {},
        {
          name: text("名称"),
          description: text("描述"),
          uuid,
          version,
          min_engine_version: { ...version, label: "最低引擎版本" },
          pack_scope: choice("作用范围", "world", "global"),
          allow_random_seed: field("允许随机种子", false),
        },
        { required: true },
      ),
      modules: list(
        "模块",
        group(
          "模块",
          { type: "data", version: [1, 0, 0], uuid: "" },
          {
            type: choice("模块类型", "data", "resources", "script", "world_template"),
            description: text("描述"),
            version,
            uuid,
            language: field("脚本语言", "javascript"),
            entry: field("入口", "scripts/main.js"),
          },
        ),
        { required: true },
      ),
      dependencies: list(
        "依赖",
        group(
          "依赖",
          { uuid: "", version: [1, 0, 0] },
          { uuid: text("UUID"), version, module_name: text("模块名") },
          {
            variants: {
              包依赖: { uuid: "", version: [1, 0, 0] },
              脚本依赖: { module_name: "@minecraft/server", version: "2.0.0" },
            },
          },
        ),
      ),
      metadata: group(
        "元数据",
        {},
        {
          authors: strings("作者"),
          license: text("许可"),
          url: text("主页"),
          product_type: text("产品类型"),
        },
      ),
      capabilities: strings("能力"),
      subpacks: list("子包", field("子包", { folder_name: "", name: "", memory_tier: 1 })),
    },
  ),
  sound_events: group(
    "声音事件映射",
    {},
    {
      block_sounds: map("方块声音", emitter),
      entity_sounds: group(
        "实体声音",
        {},
        {
          defaults: { ...emitter, label: "默认声音" },
          entities: map("实体覆盖", emitter),
        },
      ),
      individual_event_sounds: group("独立事件", { events: {} }, { events: map("事件", binding) }),
      interactive_sounds: group(
        "交互声音",
        {},
        {
          block_sounds: map("方块交互", emitter),
          entity_sounds: group(
            "实体交互",
            {},
            { defaults: emitter, entities: map("实体", emitter) },
          ),
        },
      ),
    },
  ),
  music: map(
    "背景音乐定义",
    group(
      "播放配置",
      { event_name: "", min_delay: 60, max_delay: 180 },
      {
        event_name: sound,
        min_delay: field("最小间隔", 60),
        max_delay: field("最大间隔", 180),
      },
    ),
  ),
  client_items: group(
    "客户端物品",
    {},
    {
      format_version: field("格式版本", "1.10.0"),
      "minecraft:item": group(
        "物品",
        {},
        {
          description: group(
            "描述",
            {},
            { identifier: field("物品 ID", "", { suggest: "items" }), category: text("分类") },
          ),
          components: group(
            "客户端组件",
            {},
            {
              "minecraft:icon": text("图标键"),
              "minecraft:render_offsets": field("渲染偏移", "tools"),
              "minecraft:use_animation": field("使用动画", "eat"),
            },
          ),
        },
      ),
    },
  ),
  ui_documents: group("界面", {}, { namespace: text("命名空间") }, { entry: control }),
  language_lists: group("语言清单", {}, { __array: list("语言代码", field("地区代码", "zh_CN")) }),
  texture_atlases: group(
    "贴图图集",
    {},
    {
      resource_pack_name: text("资源包名称"),
      texture_name: choice("图集", "atlas.items", "atlas.terrain"),
      padding: field("边距", 8),
      num_mip_levels: field("多级纹理层数", 4),
      texture_data: map("贴图映射", atlasEntry),
    },
  ),
};
