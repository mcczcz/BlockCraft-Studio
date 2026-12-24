import { choice, definition, expression, field, group, identifier, list, map, vector } from "./packFields.js";

// https://bedrock.dev/docs/stable/Particles
const render = { material: "particles_alpha", texture: "textures/particle/particles" };
const billboard = {
  size: [0.1, 0.1], facing_camera_mode: "rotate_xyz",
  uv: { texturewidth: 128, textureheight: 128, uv: [0, 0], uv_size: [8, 8] },
};
export const particleTemplate = {
  description: { basic_render_parameters: render },
  components: {
    "minecraft:emitter_rate_steady": { spawn_rate: 10, max_particles: 50 },
    "minecraft:emitter_lifetime_looping": { active_time: 1 },
    "minecraft:emitter_shape_point": { direction: [0, 1, 0] },
    "minecraft:particle_lifetime_expression": { max_lifetime: 1 },
    "minecraft:particle_initial_speed": 1,
    "minecraft:particle_motion_dynamic": {},
    "minecraft:particle_appearance_billboard": billboard,
  },
};
const origin = [0, 0, 0];
const offset = vector("偏移", origin);
const direction = { ...vector("方向", [0, 1, 0]), variants: { 向量: [0, 1, 0], 向外: "outwards", 向内: "inwards" } };
const edge = field("仅表面发射", false);
const radius = expression("半径", 1);
const shape = { exclusive: "发射形状" };
const lifetime = { exclusive: "发射器生命周期" };
const rate = { exclusive: "发射速率" };
const max = expression("最大粒子数", 50);
const active = expression("活动时间（秒）", 1);
const event = field("事件名", "start");
const events = {
  creation_event: { ...event, label: "创建事件" }, expiration_event: { ...event, label: "结束事件" },
  timeline: map("时间轴（秒）", event),
};
const uv = (label: string, pair = [0, 0]) => vector(label, pair, ["U", "V"]);
const flipbook = { base_UV: [0, 0], size_UV: [8, 8], step_UV: [8, 0], frames_per_second: 8, max_frame: 8 };
const components = {
  "minecraft:emitter_rate_instant": group("瞬间发射", { num_particles: 10 }, { num_particles: expression("粒子数", 10) }, rate),
  "minecraft:emitter_rate_manual": group("手动发射", { max_particles: 50 }, { max_particles: max }, rate),
  "minecraft:emitter_rate_steady": group("持续发射", { spawn_rate: 10, max_particles: 50 }, {
    spawn_rate: expression("每秒发射数", 10), max_particles: max,
  }, rate),
  "minecraft:emitter_lifetime_once": group("单次发射", { active_time: 1 }, { active_time: active }, lifetime),
  "minecraft:emitter_lifetime_looping": group("循环发射", { active_time: 1 }, {
    active_time: active, sleep_time: expression("暂停时间（秒）", 0),
  }, lifetime),
  "minecraft:emitter_lifetime_expression": group("表达式控制发射", { activation_expression: 1 }, {
    activation_expression: expression("激活条件", 1), expiration_expression: expression("结束条件", 0),
  }, lifetime),
  "minecraft:emitter_lifetime_events": group("发射器事件", {}, {
    ...events, travel_distance_events: map("移动距离事件", event),
    looping_travel_distance_events: list("循环距离事件", field("规则", { distance: 1, effects: ["start"] })),
  }),
  "minecraft:emitter_initialization": group("发射器初始化", {}, {
    creation_expression: field("创建时执行", ""), per_update_expression: field("更新时执行", ""),
  }),
  "minecraft:emitter_local_space": group("局部坐标空间", { position: true }, {
    position: field("跟随位置", true), rotation: field("跟随旋转", true), velocity: field("继承速度", true),
  }),
  "minecraft:emitter_shape_point": group("点状", { direction: [0, 1, 0] }, { offset, direction: vector("方向", [0, 1, 0]) }, shape),
  "minecraft:emitter_shape_sphere": group("球体", { radius: 1 }, { offset, radius, surface_only: edge, direction }, shape),
  "minecraft:emitter_shape_box": group("长方体", { half_dimensions: [1, 1, 1] }, {
    offset, half_dimensions: vector("各轴半长", [1, 1, 1]), surface_only: edge, direction,
  }, shape),
  "minecraft:emitter_shape_disc": group("圆盘", { radius: 1 }, {
    offset, plane_normal: choice("法线", "y", "x", "z"), radius, surface_only: edge, direction,
  }, shape),
  "minecraft:emitter_shape_custom": group("自定义形状", { offset: origin, direction: [0, 1, 0] }, {
    offset, direction: vector("方向", [0, 1, 0]),
  }, shape),
  "minecraft:emitter_shape_entity_aabb": group("实体包围盒", {}, { surface_only: edge, direction }, shape),
  "minecraft:particle_lifetime_expression": group("粒子生命周期", { max_lifetime: 1 }, {
    max_lifetime: expression("最大寿命（秒）", 1), expiration_expression: expression("消失条件", 0),
  }),
  "minecraft:particle_lifetime_events": group("粒子事件", {}, events),
  "minecraft:particle_initial_speed": field("初始速度", 1, { molang: true, axes: ["X", "Y", "Z"], item: expression("速度", 0), variants: { 速率: 1, 向量: [0, 1, 0], Molang: "1.0" } }),
  "minecraft:particle_initial_spin": group("初始旋转", { rotation: 0 }, {
    rotation: expression("角度", 0), rotation_rate: expression("角速度", 0),
  }),
  "minecraft:particle_motion_dynamic": group("动力学", {}, {
    linear_acceleration: vector("线加速度", [0, -9.8, 0]), linear_drag_coefficient: expression("线性阻力", 0),
    rotation_acceleration: expression("角加速度", 0), rotation_drag_coefficient: expression("旋转阻力", 0),
  }),
  "minecraft:particle_motion_parametric": group("参数化运动", { relative_position: origin }, {
    relative_position: vector("相对位置", origin), direction: vector("方向", [0, 1, 0]), rotation: expression("旋转", 0),
  }),
  "minecraft:particle_motion_collision": group("碰撞", { enabled: true, collision_radius: 0.1 }, {
    enabled: field("启用碰撞", true, { molang: true, variants: { 开启: true, 关闭: false, Molang: "1.0" } }), collision_drag: field("碰撞阻力", 0),
    coefficient_of_restitution: field("反弹系数", 0), collision_radius: field("碰撞半径（≤ 0.5）", 0.1),
    expire_on_contact: field("碰撞时消失", false), events: list("碰撞事件", field("事件", { event: "hit", min_speed: 0 })),
  }),
  "minecraft:particle_expire_if_in_blocks": list("进入方块时消失", field("方块 ID", "minecraft:water")),
  "minecraft:particle_expire_if_not_in_blocks": list("离开方块时消失", field("方块 ID", "minecraft:water")),
  "minecraft:particle_kill_plane": vector("消失平面", [0, 1, 0, 0], ["A", "B", "C", "D"]),
  "minecraft:particle_appearance_billboard": group("粒子面片", billboard, {
    size: vector("尺寸", [0.1, 0.1], ["宽", "高"]),
    facing_camera_mode: choice("朝向模式", "rotate_xyz", "rotate_y", "lookat_xyz", "lookat_y", "direction_x", "direction_y", "direction_z", "lookat_direction", "emitter_transform_xy", "emitter_transform_xz", "emitter_transform_yz"),
    direction: group("朝向", { mode: "derive_from_velocity" }, {
      mode: choice("来源", "derive_from_velocity", "custom_direction"),
      min_speed_threshold: field("最低速度", 0.01), custom_direction: vector("自定义方向", [0, 1, 0]),
    }),
    uv: group("贴图区域", billboard.uv, {
      texturewidth: field("贴图宽度", 128), textureheight: field("贴图高度", 128),
      uv: uv("起点"), uv_size: uv("区域大小", [8, 8]),
      flipbook: group("序列帧", flipbook, {
        base_UV: uv("起点"), size_UV: uv("帧大小", [8, 8]), step_UV: uv("步长", [8, 0]),
        frames_per_second: field("每秒帧数", 8), max_frame: expression("最大帧数", 8),
        stretch_to_lifetime: field("匹配生命周期", true), loop: field("循环", true),
      }),
    }),
  }),
  "minecraft:particle_appearance_lighting": field("环境光照", {}),
  "minecraft:particle_appearance_tinting": group("粒子着色", { color: "#FFFFFF" }, {
    color: field("颜色", "#FFFFFF", { axes: ["R", "G", "B", "A"], item: expression("颜色通道", 1),
      variants: { 颜色: "#FFFFFF", RGBA: [1, 1, 1, 1], 渐变: { gradient: ["#FFFFFF", "#000000"], interpolant: "variable.particle_age / variable.particle_lifetime" } },
      fields: { gradient: list("渐变色", field("颜色", "#FFFFFF")), interpolant: expression("插值", 0) },
    }),
  }),
};

export const particleFields = definition("particle_effect", group("粒子效果", {}, {
  description: group("基本信息", particleTemplate.description, {
    identifier,
    basic_render_parameters: group("渲染参数", render, {
      material: choice("材质", "particles_alpha", "particles_blend", "particles_add", "particles_opaque"),
      texture: field("贴图", render.texture, { suggest: "textures" }),
    }, { required: true }),
  }, { required: true }),
  components: group("粒子组件", {}, components, { required: true }),
  curves: map("曲线", group("曲线", { type: "linear", nodes: [0, 1], input: "variable.particle_age", horizontal_range: 1 }, {
    type: choice("插值方式", "linear", "catmull_rom", "bezier", "bezier_chain"),
    nodes: list("节点", expression("节点值", 0)), input: expression("输入", 0), horizontal_range: expression("横向范围", 1),
  }), { prefix: "variable." }),
  events: map("粒子事件", group("事件", {}, {
    expression: field("表达式", ""), sound_effect: group("声音", { event_name: "" }, { event_name: field("事件名", "", { suggest: "sounds" }) }),
    particle_effect: group("子粒子", { effect: "", type: "emitter" }, {
      effect: field("粒子 ID", "", { suggest: "particles" }), type: choice("类型", "emitter", "emitter_bound", "particle", "particle_with_velocity"),
      pre_effect_expression: field("执行前表达式", ""),
    }),
    sequence: list("顺序执行", field("事件", {})), randomize: list("随机执行", field("事件", { weight: 1 })),
  })),
}));
