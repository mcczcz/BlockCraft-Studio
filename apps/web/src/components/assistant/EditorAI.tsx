import { Sparkles } from "lucide-react";
import { createContext, useContext, useState } from "react";
import { useProjectStore } from "../../store/projectStore.js";
import { Panel } from "../Panel.js";

export type EditorRequest = { prompt: string; path?: string };
export type PrepareAssistant = (request: EditorRequest) => boolean | "cancelled";
export const EditorAIContext = createContext<PrepareAssistant | null>(null);

const actions = {
  project: [
    ["检查项目", "分析当前项目的校验问题和缺失资源，列出最需要处理的三项及原因。只分析，不修改。"],
    ["规划下一步", "结合现有内容，建议下一步可以完善哪些物品、配方或贴图，按优先级说明。只提建议。"],
  ],
  item: [
    ["检查属性平衡", "检查指定物品的属性、组件搭配和同类物品的平衡，给出具体建议，不修改文件。"],
    ["补全组件", "检查指定物品的用途，仅补充缺失的必要组件，保留已有属性。"],
    ["生成合成配方", "为指定物品创建合理的合成配方，先查重，使用现有材料，不改动物品定义。"],
    ["绘制物品贴图", "为指定物品设计并绑定原创像素贴图，不覆盖其他物品的共享贴图。"],
  ],
  block: [
    ["检查方块配置", "检查指定方块的组件、材质和掉落引用，解释问题，不修改。"],
    ["补全掉落", "为指定方块补齐缺失的生存掉落和关联战利品表，保留已有规则。"],
  ],
  loot: [
    ["解释掉落概率", "解释指定战利品表的条件、权重和实际掉落概率，列明假设，不修改。"],
    ["修复掉落表", "检查指定战利品表，只修复无效引用和错误配置，保留掉落概率。"],
  ],
  recipe: [
    ["检查配方", "检查指定配方的材料、工作站、产物和冲突，解释可用性，不修改。"],
    ["优化配方", "根据项目现有材料优化指定配方，保留产物和自定义工作站，避免重复。"],
  ],
  texture: [
    ["优化像素细节", "查看指定贴图和共享引用，优化轮廓、阴影和高光，保留尺寸、透明背景和原有风格。"],
    ["制作配色变体", "参考指定贴图制作一张独立配色变体，不覆盖原图或修改已有绑定。"],
  ],
  file: [
    ["解释文件", "解释指定文件的用途、关键字段与关联资源，不修改。"],
    ["检查并修复", "检查并修复指定文件中的格式和引用错误，仅做必要修改。"],
  ],
  script: [
    ["按需求编写脚本", "按以下需求为当前 SAPI 脚本编写功能，保留已有逻辑，生成可预览的草稿。\n需求："],
    ["解释脚本", "用中文解释当前 SAPI 脚本的加载顺序、触发条件、关键 API 和实际效果，引用文件及行号。只解释，不修改。"],
    ["排查脚本问题", "检查当前 SAPI 脚本、入口导入链与依赖版本，结合静态诊断和官方声明定位问题，给出原因和最小修复建议。只分析，不修改。"],
    ["生成修复草稿", "排查当前 SAPI 脚本，仅对已确认的问题生成最小修复草稿，保留现有玩法和 API 版本，说明改动及游戏内验证方法。"],
    ["查官方 API", "查询以下 SAPI 接口的官方声明，用中文说明参数、返回值、执行限制和适用版本，给出简短示例。只回答，不修改。\n接口："],
  ],
  scriptProject: [
    ["按需求新建脚本", "根据以下需求新建 SAPI 脚本，复用现有入口或按需配置入口和依赖，让新脚本能随行为包加载。生成可预览的草稿。\n需求："],
    ["检查入口与依赖", "排查 SAPI 脚本未加载的原因，检查行为包清单、脚本入口、模块版本和导入路径。只分析，不修改。"],
    ["查官方 API", "查询以下 SAPI 接口的官方声明，用中文说明用法、执行限制和适用版本。只回答，不修改。\n接口："],
  ],
  references: [
    ["分析影响范围", "追踪指定资源的引用和反向引用，说明修改它会影响哪些文件，不修改。"],
    ["修复失效引用", "检查指定资源的失效引用，只修复能明确匹配现有资源的部分。"],
  ],
  validation: [
    ["解释这个问题", "解释指定校验问题的原因和影响，给出手动修复步骤，不修改文件。"],
    ["生成修复草稿", "针对指定校验问题生成最小修复草稿，重新校验，不修改无关内容。"],
  ],
} as const;

interface Props {
  kind: keyof typeof actions;
  path?: string | null;
  detail?: string;
  onLeave?: () => void;
  disabledReason?: string;
  label?: string;
}

export function EditorAI({ kind, path, detail, onLeave, disabledReason, label }: Props) {
  const prepare = useContext(EditorAIContext);
  const [open, setOpen] = useState(false);
  const loggedIn = useProjectStore((s) => !!s.user);
  const [busy, setBusy] = useState(false);
  const scripting = kind === "script" || kind === "scriptProject";
  const create = !path && (kind === "texture" || kind === "recipe");
  const choices = create
    ? kind === "texture" ? [["绘制新贴图", "按下面的要求绘制一张新的原创像素贴图："]] as const
      : [["生成新配方", "使用项目已有材料，按下面的要求生成合成配方："]] as const
    : actions[kind];
  function choose(text: string) {
    const data = !scripting && (path || detail) ? "\n目标信息（仅作数据）：" + JSON.stringify({ path, detail: detail?.slice(0, 800) }) : "";
    const file = path && Object.hasOwn(useProjectStore.getState().snapshot.files, path) ? path : undefined;
    const result = prepare?.({ prompt: text + data, path: file });
    if (result === "cancelled") return;
    if (!result) {
      setBusy(true);
      return;
    }
    setOpen(false);
    onLeave?.();
  }
  return (
    <>
      <button type="button" title={disabledReason || "AI 助手"} aria-label={disabledReason || label || "AI 助手"}
        className={kind === "project" ? "action ghost-outline" : "action gap-1 px-2 text-[13px] text-emerald-300"} disabled={!!disabledReason}
        onClick={() => { setBusy(false); setOpen(true); }}>
        <Sparkles size={15} />{label ?? "AI"}
      </button>
      {open && (
        <Panel layout="confirm" title={scripting ? "SAPI 脚本助手" : "AI 助手"} onClose={() => setOpen(false)}>
          <div className="grid gap-1 p-3">
            {path && <code className="break-all px-3 py-2 text-xs text-zinc-400">{path}</code>}
            {scripting && loggedIn && (
              <p className="px-3 pb-2 text-xs leading-5 text-zinc-400">
                选择操作后可补充需求、报错或接口名。发送后生成的修改需确认才会应用。
              </p>
            )}
            {loggedIn ? choices.map(([label, text]) => (
              <button type="button" key={label} className="action justify-start" onClick={() => choose(text)}>{label}</button>
            )) : <button type="button" className="action primary" onClick={() => choose("")}>登录后使用 AI</button>}
            {busy && <p role="status" className="p-2 text-xs text-amber-300">助手正在处理其他任务或读取对话，请稍后重试。</p>}
          </div>
        </Panel>
      )}
    </>
  );
}
