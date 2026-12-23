import { ArrowLeft, Play, X } from "lucide-react";
import type { Assistant } from "./useAssistant.js";
import type { Call } from "./history.js";

export function TaskPlan({ assistant: a }: { assistant: Assistant }) {
  const steps = a.plan;
  if (!steps) return null;
  return (
    <section className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
        <h3 className="font-semibold">确认任务计划</h3>
        <p className="whitespace-pre-wrap break-words text-sm text-zinc-300">{a.prompt}</p>
        <p className="text-xs text-zinc-400">可直接修改步骤或移除不需要的任务。执行后先预览草稿。</p>
        {steps.map((step, index) => (
          <div key={index} className="flex items-start gap-2">
            <span className="mt-2 text-emerald-300">{index + 1}.</span>
            <textarea aria-label={"任务 " + (index + 1)} rows={2} maxLength={180}
              className="control min-w-0 flex-1 resize-y" value={step}
              onChange={(e) => a.setPlan(steps.map((s, i) => i === index ? e.target.value : s))} />
            <button type="button" className="action px-2" aria-label={"移除任务 " + (index + 1)}
              disabled={steps.length === 1} onClick={() => a.setPlan(steps.filter((_, i) => i !== index))}>
              <X size={16} />
            </button>
          </div>
        ))}
        {a.references.length > 0 && <p className="break-all text-xs text-zinc-400">重点参考：{a.references.join("、")}</p>}
        {(a.error || a.inputError || a.selection.error || a.draft?.unresolved) ? (
          <p role="alert" className="text-sm text-amber-300">
            {a.error || a.inputError || a.selection.error || "请返回处理草稿冲突后重新规划。"}
          </p>
        ) : null}
      </div>
      <div className="space-y-2 border-t border-ink/8 p-3">
        <p className="text-xs text-zinc-400">执行将再计一次发送，使用完整项目快照{a.draft ? "（含当前草稿）" : ""}。</p>
        <div className="flex justify-between gap-2">
          <button type="button" className="action" onClick={() => a.setPlan(undefined)}><ArrowLeft size={16} />返回修改</button>
          <button type="button" className="action primary" disabled={!a.canSend || steps.some((s) => !s.trim())}
            onClick={() => void a.submit()}><Play size={15} />开始执行</button>
        </div>
      </div>
    </section>
  );
}

export function TaskProgress({ steps, calls, live = false }: { steps: string[]; calls: Call[]; live?: boolean }) {
  const done = new Set(calls.filter((c) => c.name === "task_done").map((c) => c.target));
  const active = calls.filter((c) => c.name === "task_start").at(-1)?.target;
  const blocked = calls.some((c) => c.name === "task_blocked");
  return (
    <div className="space-y-2 py-1 text-xs">
      <div className="flex items-center gap-3 font-medium">
        <span>任务进度 {done.size}/{steps.length}</span>
        <progress className="min-w-0 flex-1 accent-emerald-500" aria-label="已完成任务数" value={done.size} max={steps.length} />
      </div>
      <ol className="space-y-1.5">
        {steps.map((step, i) => {
          const id = String(i + 1);
          const state = done.has(id) ? "已完成" : active === id ? live && !blocked ? "执行中" : "未完成" : "未开始";
          return (
            <li className="flex items-start gap-2" key={i}>
              <span className={"shrink-0 " + (state === "未完成" ? "text-amber-300" : state === "未开始" ? "text-zinc-400" : "text-emerald-300")}>{state}</span>
              <span className="break-words">{step}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
