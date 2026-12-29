import { isItemFilePath, isRecipeFilePath } from "@mc-studio/bedrock";
import {
  ArrowRightLeft,
  AudioLines,
  Blocks,
  Bone,
  BookOpen,
  Box,
  BoxSelect,
  Camera,
  Clock3,
  CloudFog,
  CloudSun,
  Code2,
  Cog,
  Compass,
  Contrast,
  Crosshair,
  Cuboid,
  Droplets,
  Egg,
  FileCode,
  FileText,
  Film,
  Focus,
  FolderClosed,
  Gift,
  Globe,
  Grid3X3,
  Image,
  Images,
  Languages,
  Layers,
  LayoutGrid,
  LayoutPanelTop,
  List,
  ListMusic,
  type LucideIcon,
  MapPinned,
  MessageSquareText,
  Mountain,
  Network,
  Palette,
  PanelsTopLeft,
  PawPrint,
  Puzzle,
  ScanEye,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Trees,
  Volume1,
  Volume2,
  Workflow,
} from "lucide-react";
import type { ComponentType } from "react";
import { DefinitionWorkspace } from "./components/DefinitionWorkspace.js";
import { FilesWorkspace } from "./components/FilesWorkspace.js";
import { ItemsWorkspace } from "./components/ItemsWorkspace.js";
import { LanguagesWorkspace } from "./components/LanguagesWorkspace.js";
import { RecipesWorkspace } from "./components/RecipesWorkspace.js";
import { ScriptsWorkspace } from "./components/scripts/ScriptsWorkspace.js";
import { isScript } from "./components/scripts/scriptProject.js";
import { ReferencesWorkspace } from "./components/ReferencesWorkspace.js";
import { TexturesWorkspace } from "./components/TexturesWorkspace.js";
import { entityPaths } from "./components/entity.js";
import { featurePaths } from "./components/feature.js";
import { isTradeTable } from "./components/trade.js";

export type PackKindId = "bp" | "rp" | "shared";

export const packs = {
  bp: { label: "行为包", badge: "BP" },
  rp: { label: "资源包", badge: "RP" },
  shared: { label: "通用与工具", badge: "BP/RP" },
} as const satisfies Record<PackKindId, { label: string; badge: string }>;

export const groups = {
  // 行为包（BP）
  bp_core: { label: "核心创作", pack: "bp", core: true },
  bp_world: { label: "世界与生成", pack: "bp", core: false },
  bp_gameplay: { label: "玩法与命令", pack: "bp", core: false },
  bp_config: { label: "行为包配置", pack: "bp", core: false },
  // 资源包（RP）
  rp_core: { label: "核心资源", pack: "rp", core: true },
  rp_models: { label: "模型与动画", pack: "rp", core: false },
  rp_textures: { label: "贴图与材质", pack: "rp", core: false },
  rp_effects: { label: "粒子与光影", pack: "rp", core: false },
  rp_audio: { label: "音效与音乐", pack: "rp", core: false },
  rp_ui: { label: "界面 UI", pack: "rp", core: false },
  // 双包通用与开发工具
  shared_config: { label: "双包配置", pack: "shared", core: false },
  tools: { label: "开发工具", pack: "shared", core: true },
} as const satisfies Record<string, { label: string; pack: PackKindId; core: boolean }>;

export type GroupId = keyof typeof groups;

export type Section = "list" | "create" | "edit" | "code";
export type Navigate = (id: WorkspaceId, section?: Section) => void;

export interface WorkspaceProps {
  module: WorkspaceModule;
  section: Section;
  navigate: Navigate;
  paths: string[];
}

interface ModuleSpec {
  id: string;
  group: GroupId;
  pack: PackKindId;
  label: string;
  icon: LucideIcon;
  matches: (path: string) => boolean;
  View: ComponentType<WorkspaceProps>;
}

// Register only ready modules. Navigation, overview counts and file routing share this list.
// Keep catch-all file workspaces (resources, references, files) at the end so specific editors match first.
export const modules = [
  // ── 行为包（BP）：核心创作 ──
  {
    id: "items",
    group: "bp_core",
    pack: "bp",
    label: "物品",
    icon: Box,
    matches: isItemFilePath,
    View: ItemsWorkspace,
  },
  {
    id: "blocks",
    group: "bp_core",
    pack: "bp",
    label: "方块",
    icon: Blocks,
    matches: (path: string) => /^BP\/blocks\/.+\.json$/i.test(path),
    View: DefinitionWorkspace,
  },
  {
    id: "entities",
    group: "bp_core",
    pack: "bp",
    label: "实体",
    icon: PawPrint,
    matches: entityPaths.entities,
    View: DefinitionWorkspace,
  },
  {
    id: "recipes",
    group: "bp_core",
    pack: "bp",
    label: "合成配方",
    icon: Grid3X3,
    matches: isRecipeFilePath,
    View: RecipesWorkspace,
  },
  {
    id: "loot_tables",
    group: "bp_core",
    pack: "bp",
    label: "战利品表",
    icon: Gift,
    matches: (path: string) => /^BP\/loot_tables\/.+\.json$/i.test(path),
    View: DefinitionWorkspace,
  },
  {
    id: "trading",
    group: "bp_core",
    pack: "bp",
    label: "交易表",
    icon: ArrowRightLeft,
    matches: isTradeTable,
    View: DefinitionWorkspace,
  },

  {
    id: "scripts",
    group: "bp_core",
    pack: "bp",
    label: "脚本 SAPI",
    icon: Code2,
    matches: isScript,
    View: ScriptsWorkspace,
  },

  // ── 行为包（BP）：世界与生成 ──
  {
    id: "spawn_rules",
    group: "bp_world",
    pack: "bp",
    label: "实体生成规则",
    icon: Egg,
    matches: entityPaths.spawn_rules,
    View: DefinitionWorkspace,
  },
  {
    id: "features",
    group: "bp_world",
    pack: "bp",
    label: "地物",
    icon: Trees,
    matches: featurePaths.features,
    View: DefinitionWorkspace,
  },
  {
    id: "feature_rules",
    group: "bp_world",
    pack: "bp",
    label: "地物生成规则",
    icon: MapPinned,
    matches: featurePaths.feature_rules,
    View: DefinitionWorkspace,
  },
  {
    id: "biomes",
    group: "bp_world",
    pack: "bp",
    label: "自定义生物群系",
    icon: Mountain,
    matches: (path: string) => /^(BP|RP)\/biomes\/.+\.json$/i.test(path),
    View: DefinitionWorkspace,
  },
  {
    id: "dimensions",
    group: "bp_world",
    pack: "bp",
    label: "维度",
    icon: Globe,
    matches: (path: string) => /^BP\/dimensions\/.+\.json$/i.test(path),
    View: DefinitionWorkspace,
  },
  {
    id: "jigsaw",
    group: "bp_world",
    pack: "bp",
    label: "拼图结构",
    icon: Puzzle,
    matches: (path: string) =>
      /^BP\/worldgen\/(?:jigsaw_structures|structures)\/.+\.json$/i.test(path),
    View: DefinitionWorkspace,
  },
  {
    id: "structure_sets",
    group: "bp_world",
    pack: "bp",
    label: "结构集",
    icon: LayoutGrid,
    matches: (path: string) => /^BP\/worldgen\/structure_sets\/.+\.json$/i.test(path),
    View: DefinitionWorkspace,
  },
  {
    id: "pools",
    group: "bp_world",
    pack: "bp",
    label: "结构模板池",
    icon: Layers,
    matches: (path: string) => /^BP\/worldgen\/template_pools\/.+\.json$/i.test(path),
    View: DefinitionWorkspace,
  },
  {
    id: "processors",
    group: "bp_world",
    pack: "bp",
    label: "结构处理器",
    icon: Cog,
    matches: (path: string) =>
      /^BP\/worldgen\/(?:processors|processor_lists)\/.+\.json$/i.test(path),
    View: DefinitionWorkspace,
  },

  // ── 行为包（BP）：玩法与命令 ──
  {
    id: "functions",
    group: "bp_gameplay",
    pack: "bp",
    label: "命令函数",
    icon: FileCode,
    matches: (path: string) => /^BP\/functions\/.+\.mcfunction$/i.test(path),
    View: DefinitionWorkspace,
  },
  {
    id: "ticks",
    group: "bp_gameplay",
    pack: "bp",
    label: "函数刻执行列表",
    icon: Clock3,
    matches: (path: string) => /^BP\/functions\/tick\.json$/i.test(path),
    View: DefinitionWorkspace,
  },
  {
    id: "dialogue",
    group: "bp_gameplay",
    pack: "bp",
    label: "NPC 对话",
    icon: MessageSquareText,
    matches: (path: string) => /^BP\/dialogue\/.+\.json$/i.test(path),
    View: DefinitionWorkspace,
  },
  {
    id: "cameras",
    group: "bp_gameplay",
    pack: "bp",
    label: "相机预设",
    icon: Camera,
    matches: (path: string) =>
      /^BP\/cameras\/presets\/(?!(?:.+\/)?(?:categories|(?:.+_)?aim_assist_preset)\.json$).+\.json$/i.test(
        path,
      ),
    View: DefinitionWorkspace,
  },
  {
    id: "aim_presets",
    group: "bp_gameplay",
    pack: "bp",
    label: "辅助瞄准预设",
    icon: Focus,
    matches: (path: string) =>
      /^BP\/(?:cameras\/presets\/(?:.+\/)?(?:.+_)?aim_assist_preset|(?:cameras\/)?aim_assist\/(?!categories(?:\/|\.json$)).+)\.json$/i.test(
        path,
      ),
    View: DefinitionWorkspace,
  },
  {
    id: "aim_categories",
    group: "bp_gameplay",
    pack: "bp",
    label: "辅助瞄准分类",
    icon: Crosshair,
    matches: (path: string) =>
      /^BP\/(?:cameras\/presets\/(?:.+\/)?categories|(?:cameras\/)?aim_assist\/categories(?:\/.+)?)\.json$/i.test(
        path,
      ),
    View: DefinitionWorkspace,
  },
  {
    id: "voxel_shapes",
    group: "bp_gameplay",
    pack: "bp",
    label: "体素形状",
    icon: Cuboid,
    matches: (path: string) => /^BP\/shapes\/.+\.json$/i.test(path),
    View: DefinitionWorkspace,
  },

  // ── 行为包（BP）：行为包配置 ──
  {
    id: "item_catalog",
    group: "bp_config",
    pack: "bp",
    label: "创造物品目录",
    icon: Box,
    matches: (path: string) => /^BP\/item_catalog\/crafting_item_catalog\.json$/i.test(path),
    View: DefinitionWorkspace,
  },
  {
    id: "behavior_texts",
    group: "bp_config",
    pack: "bp",
    label: "行为包语言",
    icon: Languages,
    matches: (path: string) => /^BP\/texts\/[^/]+\.lang$/i.test(path),
    View: DefinitionWorkspace,
  },

  // ── 资源包（RP）：核心资源 ──
  {
    id: "textures",
    group: "rp_core",
    pack: "rp",
    label: "贴图编辑器",
    icon: Palette,
    matches: (path: string) => /^RP\/textures\/.+\.png$/i.test(path),
    View: TexturesWorkspace,
  },
  {
    id: "languages",
    group: "rp_core",
    pack: "rp",
    label: "多语言",
    icon: Languages,
    matches: (path: string) => /^RP\/texts\/[^/]+\.lang$/.test(path),
    View: LanguagesWorkspace,
  },

  // ── 资源包（RP）：模型与动画 ──
  {
    id: "client_entities",
    group: "rp_models",
    pack: "rp",
    label: "客户端实体",
    icon: PawPrint,
    matches: (path: string) => /^RP\/entity\/.+\.json$/i.test(path),
    View: DefinitionWorkspace,
  },
  {
    id: "geometries",
    group: "rp_models",
    pack: "rp",
    label: "几何模型定义",
    icon: Cuboid,
    matches: (path: string) => /^RP\/models\/.+\.json$/i.test(path),
    View: DefinitionWorkspace,
  },
  {
    id: "animations",
    group: "rp_models",
    pack: "rp",
    label: "动画定义",
    icon: Bone,
    matches: (path: string) => /^(BP|RP)\/animations\/.+\.json$/i.test(path),
    View: DefinitionWorkspace,
  },
  {
    id: "animation_controllers",
    group: "rp_models",
    pack: "rp",
    label: "动画控制器",
    icon: Workflow,
    matches: (path: string) => /^(BP|RP)\/animation_controllers\/.+\.json$/i.test(path),
    View: DefinitionWorkspace,
  },
  {
    id: "render_controllers",
    group: "rp_models",
    pack: "rp",
    label: "渲染控制器",
    icon: SlidersHorizontal,
    matches: (path: string) => /^RP\/render_controllers\/.+\.json$/i.test(path),
    View: DefinitionWorkspace,
  },
  {
    id: "attachables",
    group: "rp_models",
    pack: "rp",
    label: "附着物",
    icon: BoxSelect,
    matches: (path: string) => /^RP\/attachables\/.+\.json$/i.test(path),
    View: DefinitionWorkspace,
  },
  {
    id: "client_items",
    group: "rp_models",
    pack: "rp",
    label: "客户端物品",
    icon: BookOpen,
    matches: (path: string) => /^RP\/items\/.+\.json$/i.test(path),
    View: DefinitionWorkspace,
  },
  {
    id: "block_culling",
    group: "rp_models",
    pack: "rp",
    label: "方块剔除规则",
    icon: ScanEye,
    matches: (path: string) => /^RP\/block_culling\/.+\.json$/i.test(path),
    View: DefinitionWorkspace,
  },

  // ── 资源包（RP）：贴图与材质 ──
  {
    id: "texture_sets",
    group: "rp_textures",
    pack: "rp",
    label: "PBR 贴图材质",
    icon: Image,
    matches: (path: string) => /^RP\/textures\/.+\.texture_set\.json$/i.test(path),
    View: DefinitionWorkspace,
  },
  {
    id: "flipbooks",
    group: "rp_textures",
    pack: "rp",
    label: "贴图序列帧",
    icon: Film,
    matches: (path: string) => /^RP\/textures\/flipbook_textures\.json$/i.test(path),
    View: DefinitionWorkspace,
  },
  {
    id: "texture_atlases",
    group: "rp_textures",
    pack: "rp",
    label: "贴图目录配置",
    icon: Images,
    matches: (path: string) => /^RP\/textures\/(item_texture|terrain_texture)\.json$/i.test(path),
    View: DefinitionWorkspace,
  },
  {
    id: "texture_list",
    group: "rp_textures",
    pack: "rp",
    label: "贴图清单",
    icon: List,
    matches: (path: string) => /^RP\/textures\/texture_list\.json$/i.test(path),
    View: DefinitionWorkspace,
  },
  {
    id: "materials",
    group: "rp_textures",
    pack: "rp",
    label: "材质定义",
    icon: Layers,
    matches: (path: string) => /^RP\/materials\/.+\.(material|json)$/i.test(path),
    View: DefinitionWorkspace,
  },

  // ── 资源包（RP）：粒子与光影 ──
  {
    id: "particles",
    group: "rp_effects",
    pack: "rp",
    label: "粒子",
    icon: Sparkles,
    matches: (path: string) => /^RP\/particles\/.+\.json$/i.test(path),
    View: DefinitionWorkspace,
  },
  {
    id: "fogs",
    group: "rp_effects",
    pack: "rp",
    label: "雾效",
    icon: CloudFog,
    matches: (path: string) => /^RP\/fogs\/.+\.json$/i.test(path),
    View: DefinitionWorkspace,
  },
  {
    id: "atmospherics",
    group: "rp_effects",
    pack: "rp",
    label: "大气设置",
    icon: CloudSun,
    matches: (path: string) => /^RP\/atmospherics\/.+\.json$/i.test(path),
    View: DefinitionWorkspace,
  },
  {
    id: "lighting",
    group: "rp_effects",
    pack: "rp",
    label: "光照设置",
    icon: Sun,
    matches: (path: string) => /^RP\/lighting\/.+\.json$/i.test(path),
    View: DefinitionWorkspace,
  },
  {
    id: "color_grading",
    group: "rp_effects",
    pack: "rp",
    label: "颜色分级",
    icon: Contrast,
    matches: (path: string) => /^RP\/color_grading\/.+\.json$/i.test(path),
    View: DefinitionWorkspace,
  },
  {
    id: "water_settings",
    group: "rp_effects",
    pack: "rp",
    label: "水体设置",
    icon: Droplets,
    matches: (path: string) => /^RP\/water\/.+\.json$/i.test(path),
    View: DefinitionWorkspace,
  },
  {
    id: "legacy_biomes",
    group: "rp_effects",
    pack: "rp",
    label: "旧版客户端群系映射",
    icon: Compass,
    matches: (path: string) => /^RP\/biomes_client\.json$/i.test(path),
    View: DefinitionWorkspace,
  },

  // ── 资源包（RP）：音效与音乐 ──
  {
    id: "sound_definitions",
    group: "rp_audio",
    pack: "rp",
    label: "声音定义",
    icon: Volume2,
    matches: (path: string) => /^RP\/sounds\/sound_definitions\.json$/i.test(path),
    View: DefinitionWorkspace,
  },
  {
    id: "sound_events",
    group: "rp_audio",
    pack: "rp",
    label: "声音事件映射",
    icon: AudioLines,
    matches: (path: string) => /^RP\/sounds\.json$/i.test(path),
    View: DefinitionWorkspace,
  },
  {
    id: "music",
    group: "rp_audio",
    pack: "rp",
    label: "背景音乐定义",
    icon: ListMusic,
    matches: (path: string) => /^RP\/sounds\/music_definitions\.json$/i.test(path),
    View: DefinitionWorkspace,
  },
  {
    id: "block_sounds",
    group: "rp_audio",
    pack: "rp",
    label: "方块外观与声音",
    icon: Volume1,
    matches: (path: string) => /^RP\/blocks\.json$/i.test(path),
    View: DefinitionWorkspace,
  },

  // ── 资源包（RP）：界面 UI ──
  {
    id: "ui_documents",
    group: "rp_ui",
    pack: "rp",
    label: "UI JSON 定义",
    icon: PanelsTopLeft,
    matches: (path: string) => /^RP\/ui\/(?!_ui_defs\.json$).+\.json$/i.test(path),
    View: DefinitionWorkspace,
  },
  {
    id: "ui_definitions",
    group: "rp_ui",
    pack: "rp",
    label: "UI 注册表",
    icon: LayoutPanelTop,
    matches: (path: string) => /^RP\/ui\/_ui_defs\.json$/i.test(path),
    View: DefinitionWorkspace,
  },

  // ── 双包通用配置 ──
  {
    id: "manifests",
    group: "shared_config",
    pack: "shared",
    label: "包清单",
    icon: FileText,
    matches: (path: string) => /^(BP|RP)\/manifest\.json$/i.test(path),
    View: DefinitionWorkspace,
  },
  {
    id: "language_lists",
    group: "shared_config",
    pack: "shared",
    label: "语言清单",
    icon: List,
    matches: (path: string) => /^(BP|RP)\/texts\/languages\.json$/i.test(path),
    View: DefinitionWorkspace,
  },

  // ── 保底文件路由留在最后 ──
  {
    id: "resources",
    group: "rp_core",
    pack: "rp",
    label: "资源包文件",
    icon: Images,
    matches: (path: string) => path.startsWith("RP/"),
    View: FilesWorkspace,
  },
  {
    id: "references",
    group: "tools",
    pack: "shared",
    label: "引用关系",
    icon: Network,
    matches: () => true,
    View: ReferencesWorkspace,
  },
  {
    id: "files",
    group: "tools",
    pack: "shared",
    label: "项目文件",
    icon: FolderClosed,
    matches: () => true,
    View: FilesWorkspace,
  },
] as const satisfies readonly ModuleSpec[];

export type WorkspaceModule = (typeof modules)[number];
export type WorkspaceId = "overview" | WorkspaceModule["id"];

export const moduleGroups = (Object.entries(groups) as [GroupId, (typeof groups)[GroupId]][])
  .map(([id, meta]) => ({
    id,
    label: meta.label,
    pack: meta.pack,
    core: meta.core,
    entries: modules.filter((entry) => entry.group === id),
  }))
  .filter((group) => group.entries.length > 0);

/** Fixed single-file registry/config modules that can open directly into edit mode when present. */
export const singletonModules = new Set<WorkspaceModule["id"]>([
  "sound_definitions",
  "sound_events",
  "music",
  "block_sounds",
  "ticks",
  "item_catalog",
  "ui_definitions",
  "flipbooks",
  "texture_list",
  "legacy_biomes",
]);

/** Modules that can contain files in both BP and RP. */
export const dualPackModules = new Set<WorkspaceModule["id"]>([
  "biomes",
  "animations",
  "animation_controllers",
  "manifests",
  "language_lists",
]);

/** Modules that do not support a standalone creation dialog from the overview/navigation. */
export const nonCreatableModules = new Set<WorkspaceModule["id"]>([
  "languages",
  "manifests",
  "resources",
  "references",
  "files",
]);

export function canCreateModule(id: WorkspaceModule["id"]): boolean {
  return !nonCreatableModules.has(id);
}
