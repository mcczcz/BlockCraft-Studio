import { choice, definition, expression, field, group, identifier, list, map, vector } from "./packFields.js";

// Microsoft Learn — Animation Controllers Reference, Render Controllers Reference.
// bedrock.dev/docs/stable/Animations and Mojang/bedrock-samples/resource_pack/attachables.
const conditional = (label: string, initial: string) =>
  field(label, initial, {
    entry: expression("条件 / 权重", "1.0"),
    conditional: true,
    variants: { 直接引用: initial, 条件引用: { [initial]: "1.0" } },
  });
const statements = (label: string) => list(label, field("语句", ""));
const animationList = list("播放动画", conditional("动画别名", "idle"));
const renderRef = "controller.render.default";
export const attachableDescription = {
  materials: { default: "entity_alphatest" },
  textures: { default: "textures/items/stick" },
  geometry: { default: "geometry.humanoid.armor.chestplate" },
  render_controllers: [renderRef],
};
const aliases = (label: string, initial: string, suggest?: "geometry" | "textures") =>
  map(label, field("资源", initial, { suggest }), { initial: { default: initial } });

export const attachable = definition("minecraft:attachable", group("附着物", {}, {
  description: group("资源绑定", attachableDescription, {
    identifier: { ...identifier, suggest: "items", hint: "通常与穿戴或手持的物品 ID 一致。" },
    item: map("关联物品", expression("条件", "1.0"), { keySuggestions: "items" }),
    enable_attachables: field("允许子附着物", true),
    materials: aliases("材质", "entity_alphatest"),
    textures: aliases("贴图", "textures/items/stick", "textures"),
    geometry: aliases("几何模型", "geometry.humanoid.armor.chestplate", "geometry"),
    render_controllers: list("渲染控制器", { ...conditional("控制器", renderRef), suggest: "render", keySuggestions: "render" }),
    animations: map("动画与控制器", field("动画 ID", "", { suggest: "animations" })),
    scripts: group("脚本", {}, {
      parent_setup: field("父实体初始化", ""),
      pre_animation: list("动画前执行", field("表达式", "")),
      should_update_bones_and_effects_offscreen: field("屏幕外更新骨骼与效果", true),
      should_update_effects_offscreen: field("屏幕外更新效果", true),
      animate: animationList,
      scale: expression("缩放", 1),
    }),
    particle_effects: map("粒子别名", field("粒子 ID", "", { suggest: "particles" })),
    sound_effects: map("声音别名", field("声音事件", "", { suggest: "sounds" })),
  }, { required: true }),
}));

export const defaultController = { initial_state: "default", states: { default: {} } };
export function animationControllers(client: boolean) {
  const state = group("状态", {}, {
    animations: animationList,
    transitions: list("状态切换", map("目标状态", expression("切换条件", "1.0"), {
      initial: { default: "1.0" }, keySuggestions: "states",
    }), { hint: "按从上到下的顺序判断，进入第一个条件成立的状态。" }),
    on_entry: statements(client ? "进入时执行 Molang" : "进入时执行命令或事件"),
    on_exit: statements(client ? "退出时执行 Molang" : "退出时执行命令或事件"),
    variables: map("局部变量", group("映射", { input: "query.ground_speed", remap_curve: { "0.0": 0, "1.0": 1 } }, {
      input: expression("输入表达式", "query.ground_speed"),
      remap_curve: map("重映射曲线", field("输出值", 0)),
    })),
    ...(client ? {
      blend_transition: field("混合过渡（秒）", 0.2, { variants: { 秒数: 0.2, 曲线: { "0.0": 0, "0.2": 1 } } }),
      blend_via_shortest_path: field("按最短路径混合", true),
      particle_effects: list("粒子效果", group("粒子", { effect: "" }, {
        effect: field("粒子别名", ""), locator: field("定位点", ""),
        bind_to_actor: field("跟随实体", true), pre_effect_script: field("播放前脚本", ""),
      })),
      sound_effects: list("声音效果", group("声音", { effect: "" }, { effect: field("声音别名", "") })),
    } : {}),
  });
  return definition("animation_controllers", map("动画控制器", group("控制器", defaultController, {
    initial_state: field("初始状态", "default", { suggest: "states" }),
    states: map("状态列表", state, { required: true, initial: { default: {} } }),
  }), { prefix: "controller.animation." }));
}

export const defaultRender = {
  geometry: "Geometry.default",
  materials: [{ "*": "Material.default" }],
  textures: ["Texture.default"],
};
const tint = (label: string) => group(label, { r: 1, g: 1, b: 1, a: 1 }, {
  r: expression("红", 1), g: expression("绿", 1), b: expression("蓝", 1), a: expression("透明度", 1),
});
const arrays = (label: string, value: string) =>
  map(label, list("数组", field("引用", value)), { prefix: "Array." });
export const renderControllers = definition("render_controllers", map("渲染控制器", group("控制器", defaultRender, {
  geometry: field("几何模型表达式", "Geometry.default"),
  materials: list("材质规则", map("骨骼匹配", field("材质表达式", "Material.default"), { initial: { "*": "Material.default" } }),
    { hint: "用 * 匹配所有骨骼。靠后的规则会覆盖先前匹配的材质。" }),
  textures: list("贴图层", field("贴图表达式", "Texture.default")),
  arrays: group("资源数组", {}, {
    textures: arrays("贴图数组", "Texture.default"),
    materials: arrays("材质数组", "Material.default"),
    geometries: arrays("模型数组", "Geometry.default"),
  }),
  part_visibility: list("部件可见性", map("骨骼匹配", expression("显示条件", "1.0"), { initial: { "*": "1.0" } })),
  uv_anim: group("UV 动画", { offset: [0, 0], scale: [1, 1] }, {
    offset: vector("偏移", [0, 0], ["U", "V"]), scale: vector("缩放", [1, 1], ["U", "V"]),
  }),
  color: tint("颜色"), overlay_color: tint("叠加颜色"), on_fire_color: tint("着火颜色"), is_hurt_color: tint("受伤颜色"),
  filter_lighting: field("过滤光照", false), ignore_lighting: field("忽略光照", false),
  light_color_multiplier: expression("光照颜色倍率", 1),
}), { prefix: "controller.render." }));

const sample = "sounds/example";
export const soundEvent = { category: "neutral", sounds: [sample] };
export const soundDefinitions = map("声音事件", group("事件", soundEvent, {
  category: choice("音量分类", "neutral", "ambient", "block", "bottle", "hostile", "music", "player", "record", "ui", "weather"),
  min_distance: field("最小距离", 1),
  max_distance: field("最大距离", 16),
  __use_legacy_max_distance: field("沿用旧版最大距离", false),
  subtitle: field("字幕翻译键", ""),
  volume: field("事件音量", 1), pitch: field("事件音调", 1),
  sounds: list("随机音频", field("音频文件", sample, {
    suggest: "audio", variants: { 路径: sample, 详细参数: { name: sample } },
    fields: {
      name: field("文件路径", sample, { suggest: "audio", required: true }),
      volume: field("音量倍率", 1), pitch: field("音调倍率", 1),
      weight: field("抽取权重", 1), stream: field("流式播放", false),
      is3D: field("空间音效", true), load_on_low_memory: field("低内存时加载", false),
      allow_concurrent_streaming: field("允许并发流式播放", false),
    },
  }), { required: true, hint: "选择资源包音频或填写不带扩展名的路径。试听播放原文件。" }),
}));
