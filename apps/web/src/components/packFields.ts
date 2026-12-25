import { TARGET_FORMAT_VERSION } from "@mc-studio/bedrock";
import type { Row } from "./blockLoot.js";

export type Suggestions =
  | "audio"
  | "textures"
  | "geometry"
  | "animations"
  | "render"
  | "particles"
  | "sounds"
  | "states"
  | "items"
  | "biomes"
  | "functions"
  | "screens"
  | "structures"
  | "bones";
export interface FieldSpec {
  label: string;
  initial: unknown;
  generate?: () => string;
  hint?: string;
  fields?: Record<string, FieldSpec>;
  entry?: FieldSpec;
  item?: FieldSpec;
  options?: string[];
  suggest?: Suggestions;
  keySuggestions?: Suggestions;
  prefix?: string;
  variants?: Record<string, unknown>;
  exclusive?: string;
  axes?: string[];
  molang?: boolean;
  required?: boolean;
  conditional?: boolean;
}

export const field = (label: string, initial: unknown, extra?: Partial<FieldSpec>): FieldSpec => ({
  label,
  initial,
  ...extra,
});
export const group = (
  label: string,
  initial: Row,
  fields: Record<string, FieldSpec>,
  extra?: Partial<FieldSpec>,
) => field(label, initial, { fields, ...extra });
export const list = (label: string, item: FieldSpec, extra?: Partial<FieldSpec>) =>
  field(label, [item.initial], { item, ...extra });
export const map = (label: string, entry: FieldSpec, extra?: Partial<FieldSpec>) =>
  field(label, {}, { entry, ...extra });
export const choice = (label: string, ...options: string[]) =>
  field(label, options[0], { options });
export const expression = (label: string, value: number | string) =>
  field(label, value, { molang: true });
export const vector = (label: string, initial: (number | string)[], axes = ["X", "Y", "Z", "W"]) =>
  field(label, initial, { axes, item: expression("分量", 0) });
export const identifier = field("标识符", "", { required: true });
export const format = field("格式版本", TARGET_FORMAT_VERSION, { required: true });
export function definition(root: string, body: FieldSpec) {
  return group("文件", {}, { format_version: format, [root]: { ...body, required: true } });
}

export const packLabels = {
  attachables: "附着物",
  particles: "粒子",
  biomes: "自定义生物群系",
  animation_controllers: "动画控制器",
  render_controllers: "渲染控制器",
  sound_definitions: "声音定义",
  item_catalog: "创造物品目录",
  dialogue: "NPC 对话",
  cameras: "相机预设",
  voxel_shapes: "体素形状",
  fogs: "雾效",
  atmospherics: "大气设置",
  lighting: "光照设置",
  color_grading: "颜色分级",
  water_settings: "水体设置",
  texture_atlases: "贴图目录配置",
  block_sounds: "方块外观与声音",
  ui_definitions: "UI 注册表",
  ticks: "函数刻执行列表",
  block_culling: "方块剔除规则",
  client_entities: "客户端实体",
  animations: "动画定义",
  geometries: "几何模型定义",
  legacy_biomes: "旧版客户端群系映射",
  ui_documents: "UI JSON 定义",
  texture_sets: "PBR 贴图材质",
  flipbooks: "贴图序列帧",
  texture_list: "贴图清单",
  sound_events: "声音事件映射",
  music: "背景音乐定义",
  client_items: "客户端物品",
  language_lists: "语言清单",
  manifests: "包清单",
  functions: "命令函数",
  behavior_texts: "行为包语言",
  materials: "材质定义",
  dimensions: "维度",
  aim_presets: "辅助瞄准预设",
  aim_categories: "辅助瞄准分类",
  jigsaw: "拼图结构",
  pools: "结构模板池",
  structure_sets: "结构集",
  processors: "结构处理器",
};
export type PackKind = keyof typeof packLabels;
export function isPackKind(id: string): id is PackKind {
  return Object.hasOwn(packLabels, id);
}
