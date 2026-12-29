import { type Ref, useEffect, useImperativeHandle, useRef, useState, useSyncExternalStore } from "react";
import type { PrepareAssistant } from "./assistant/EditorAI.js";
import { TaskPlan, TaskProgress } from "./assistant/TaskPlan.js";
import { Check, History, LoaderCircle, MessageSquarePlus, Send, Sparkles, Square, X } from "lucide-react";
import { Panel } from "./Panel.js";
import { Preview, summary } from "./assistant/DraftPreview.js";
import { ReferencePicker } from "./assistant/ReferencePicker.js";
import { ThreadList } from "./assistant/ThreadList.js";
import type { Call } from "./assistant/history.js";
import { type Assistant, type AssistantStatus, useAssistant } from "./assistant/useAssistant.js";

const labels: Record<string, string> = {
  task_start: "开始任务",
  task_done: "完成任务",
  task_blocked: "任务暂停",
  analyze_project: "分析项目",
  inspect_scripts: "检查 SAPI 入口、依赖与代码",
  lookup_script_api: "查阅 SAPI 官方声明",
  inspect_references: "追踪引用",
  list_files: "列出文件",
  search_files: "搜索项目",
  read_file: "读取文件",
  list_item_components: "查阅物品组件",
  list_stations: "查找工作站",
  validate_project: "校验项目",
  edit_file: "修订文件",
  edit_files: "批量修订文件",
  tool_parameters: "工具参数检查",
  check_draft: "草稿复检",
  correct_draft: "开始自动修正",
  verify_correction: "修正结果",
  write_file: "写入草稿",
  add_item: "创建物品",
  draw_texture: "绘制贴图",
  inspect_texture: "读取像素",
  retouch_texture: "修改贴图",
  bind_texture: "绑定贴图",
  set_item_component: "配置组件",
  remove_item_component: "移除组件",
  save_recipe: "编辑配方",
};

function Trace({ calls }: { calls: Call[] }) {
  if (!calls.length) return null;
  return (
    <ol className="space-y-1 text-xs">
      {calls.map((c, i) => (
        <li key={i} className={c.error ? "text-amber-300" : "text-zinc-400"}>
          {i + 1}. {labels[c.name] ?? c.name} <code className="break-all">{c.target}</code>
          {c.error && <span> · {c.error}</span>}
        </li>
      ))}
    </ol>
  );
}

function ExecutionProgress({ assistant: a }: { assistant: Assistant }) {
  const { calls, startedAt } = a;
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const seconds = Math.max(0, Math.floor((now - startedAt) / 1000));
  const last = calls.at(-1);
  const correcting = calls.some((call) => call.name === "correct_draft");
  const status = !last
    ? a.planning ? "正在生成任务计划…" : "正在处理需求…"
    : last.name === "verify_correction" || last.name === "check_draft"
      ? "正在整理校验结果…"
      : last.error
        ? "正在处理工具报错…"
        : correcting ? "正在修正新增错误…" : "正在继续执行…";
  return (
    <div className="space-y-2 rounded-xl border border-ink/8 bg-zinc-950/40 p-3 text-xs">
      <div className="flex items-center gap-2 text-emerald-300">
        <LoaderCircle size={15} className="shrink-0 animate-spin" />
        {status}
        <span aria-live="off" className="ml-auto shrink-0 font-mono tabular-nums text-zinc-400">
          {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
        </span>
      </div>
      {a.plan && <TaskProgress steps={a.plan} calls={calls} live />}
      {last && (
        <>
          <p className={last.error ? "text-amber-300" : "text-zinc-300"}>
            最近：{labels[last.name] ?? last.name} <code className="break-all">{last.target}</code>
            {last.error && <span> · {last.error}</span>}
          </p>
          <details>
            <summary className="cursor-pointer text-zinc-400">查看执行记录 · {calls.length} 条</summary>
            <div className="mt-2 max-h-48 overflow-y-auto"><Trace calls={calls} /></div>
          </details>
        </>
      )}
    </div>
  );
}

function Messages({ assistant: a }: { assistant: Assistant }) {
  const { turns } = a.history.thread;
  const latest = useRef<HTMLDivElement>(null);
  const preview = useRef<HTMLDivElement>(null);
  useEffect(() => {
    latest.current?.scrollIntoView({ block: "start" });
  }, [turns, a.busy, a.calls]);
  return (
    <>
      <div
        className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 text-sm [overflow-wrap:anywhere]"
        aria-live="polite"
      >
        {!turns.length && !a.busy && (
          <div className="space-y-2 py-3">
            <h3 className="font-semibold">想给这个模组加点什么？</h3>
            <p className="leading-relaxed text-zinc-400">
              直接提问，或选好参考文件再描述需求。修改会先生成草稿，确认后才写入项目。
            </p>
            <p className="text-xs text-zinc-400">对话和草稿保存在本机，可在历史中删除。</p>
          </div>
        )}
        {turns.map((t, i) => (
          <div
            key={i}
            ref={!a.busy && i === turns.length - 1 ? latest : undefined}
            className={t.role === "user"
              ? "ml-auto w-fit max-w-[92%] rounded-xl bg-emerald-400/10 px-4 py-2"
              : "space-y-2"}
          >
            {t.steps && <TaskProgress steps={t.steps} calls={t.calls ?? []} />}
            {!!t.calls?.length && (
              <details className="rounded-lg bg-zinc-950/60 p-2">
                <summary className="cursor-pointer text-xs text-zinc-400">
                  执行记录 · {t.calls.length} 条
                  {t.calls.some((c) => c.error) ? " · 包含失败记录" : ""}
                </summary>
                <div className="pt-2"><Trace calls={t.calls} /></div>
              </details>
            )}
            <p className="whitespace-pre-wrap leading-relaxed">{t.content}</p>
            {t.files?.map((path) => (
              <code key={path} className="mt-1 block break-all text-xs text-emerald-300">@{path}</code>
            ))}
          </div>
        ))}
        {a.busy && (
          <div className="space-y-3">
            <p className="ml-auto w-fit rounded-xl bg-emerald-400/10 px-4 py-2">{a.prompt}</p>
            <div ref={latest}>
              <ExecutionProgress assistant={a} />
            </div>
          </div>
        )}
        {a.draft && (
          <div ref={preview}>
            <Preview assistant={a} draft={a.draft} />
          </div>
        )}
      </div>
      {a.draft && (
        <div className="flex shrink-0 flex-wrap items-center gap-1 border-t border-ink/10 px-3 py-1">
          <button
            type="button"
            className="action mr-auto px-1 text-xs text-amber-300"
            onClick={() => preview.current?.scrollIntoView({ block: "start" })}
          >
            {a.draft.unresolved ? `${a.draft.unresolved} 处冲突` : `查看 ${a.draft.paths.length} 项改动`}
          </button>
          <button
            type="button"
            className="action px-2 text-xs"
            disabled={a.busy}
            onClick={() => a.finish(false)}
          >
            放弃草稿
          </button>
          {!!a.draft.addedErrors.length && (
            <span className="text-xs font-semibold text-red-300">
              新增 {a.draft.addedErrors.length} 个错误
            </span>
          )}
          <button
            type="button"
            className="action primary px-2 text-xs"
            disabled={!!a.draft.unresolved || a.busy}
            onClick={() => a.finish(true)}
          >
            <Check size={15} />
            {a.draft.addedErrors.length ? "仍然应用" : a.draft.paths.length ? "确认应用" : "结束草稿"}
          </button>
        </div>
      )}
    </>
  );
}

const effortLabels: Record<string, string> = {
  low: "低",
  medium: "中",
  high: "高",
  xhigh: "极高",
};

function ModelPicker({ assistant: a }: { assistant: Assistant }) {
  const { model, models, reasoningEffort, selectModel, selectEffort, error } = a.selection;
  if (error) return <p role="alert" className="text-xs text-red-300">{error}</p>;
  if (!model) return <p className="text-xs text-zinc-400">正在加载模型…</p>;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_7rem] gap-2 text-xs text-zinc-400">
      <label className="grid min-w-0 gap-1">
        AI 模型
        <select
          className="control w-full min-h-8 px-2 py-1 text-xs"
          value={model.id}
          disabled={a.busy}
          onChange={(event) => selectModel(event.target.value)}
        >
          {models.map(({ id }) => <option key={id} value={id}>{id}</option>)}
        </select>
      </label>
      <label className="grid min-w-0 gap-1">
        思考等级
        <select
          className="control w-full min-h-8 px-2 py-1 text-xs"
          value={reasoningEffort}
          disabled={a.busy || !model.reasoningEfforts.length}
          onChange={(event) => selectEffort(event.target.value)}
        >
          <option value="">模型默认</option>
          {model.reasoningEfforts.map((effort) => (
            <option key={effort} value={effort}>{effortLabels[effort]}</option>
          ))}
        </select>
      </label>
    </div>
  );
}

function Composer({ assistant: a }: { assistant: Assistant }) {
  const input = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (a.editorRequest) input.current?.focus();
  }, [a.editorRequest]);
  return (
    <div className="shrink-0 space-y-2 border-t border-ink/10 px-3 pt-1 pb-3">
      <ReferencePicker assistant={a} />
      <ModelPicker assistant={a} />
      {(a.error || a.inputError) && (
        <p role="alert" className="max-h-20 overflow-auto break-all text-xs text-red-300">
          {a.error || a.inputError}
        </p>
      )}
      <form
        className="flex items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          void a.submit();
        }}
      >
        <textarea
          ref={input}
          aria-label="发送给 AI 的需求"
          className="control min-w-0 flex-1 resize-none"
          rows={2}
          maxLength={4000}
          value={a.prompt}
          onChange={(event) => a.setPrompt(event.target.value)}
          disabled={a.busy}
          placeholder={a.draft?.unresolved ? "请先选择冲突文件的版本…" : a.draft ? "继续调整草稿…" : "输入你的问题或需求…"}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              void a.submit();
            }
          }}
        />
        <div className="flex flex-col gap-1">
          <button type="button" className="action min-h-8 px-2 text-xs" disabled={!a.canSend}
            onClick={() => void a.submit(true)}>先规划</button>
          <button type="submit" className="action primary min-h-9 px-3" disabled={!a.canSend}>
            <Send size={15} />发送
          </button>
        </div>
      </form>
      <p className="text-xs text-zinc-400">
        将发送给 AI：{a.draft ? "完整项目快照（含当前草稿）" : "完整项目快照"}。
        已选 {a.references.length} 个参考文件，仅用于标记重点。规划和执行各计一次发送。
      </p>
    </div>
  );
}

function Conversation({ assistant: a }: { assistant: Assistant }) {
  const [historyOpen, setHistoryOpen] = useState(false);
  useEffect(() => setHistoryOpen(false), [a.editorRequest]);
  return (
    <>
      {a.history.saveFailed && (
        <p role="alert" className="p-2 text-xs text-amber-300">
          对话未能保存到本机，刷新或切换项目可能丢失草稿。
        </p>
      )}
      {a.history.error && <p role="alert" className="p-2 text-xs text-red-300">{a.history.error}</p>}
      {!historyOpen && !a.history.loading && a.retryValidation && (
        <div className="flex shrink-0 flex-wrap items-center gap-1 border-b border-ink/8 px-3 py-1 text-xs">
          <span role="alert" className="mr-auto text-amber-300">{a.validationMessage}</span>
          {!!a.history.thread.changes.length && (
            <button type="button" className="action px-2 text-xs" disabled={a.busy} onClick={() => a.finish(false)}>
              放弃草稿
            </button>
          )}
          <button type="button" className="action ghost-outline px-2 text-xs" onClick={a.retryValidation}>
            重试
          </button>
        </div>
      )}
      {historyOpen ? (
        <ThreadList assistant={a} onBack={() => setHistoryOpen(false)} />
      ) : a.plan && !a.busy ? (
        <TaskPlan assistant={a} />
      ) : a.history.loading ? (
        <p className="p-4 text-sm text-zinc-400">正在读取本机对话…</p>
      ) : (
        <>
          <div className="flex shrink-0 flex-wrap items-center gap-1 border-b border-ink/8 px-3 py-1 text-xs text-zinc-400">
            <span className="mr-auto">
              {!a.retryValidation && (a.validationMessage || summary(a.draft?.after ?? a.validation))}
            </span>
            <button
              type="button"
              className="action px-2 text-xs"
              disabled={a.busy}
              onClick={() => setHistoryOpen(true)}
            >
              <History size={15} />历史
            </button>
            <button
              type="button"
              className="action px-2 text-xs"
              disabled={a.busy || !a.history.thread.turns.length}
              onClick={() => void a.selectThread()}
            >
              <MessageSquarePlus size={15} />新对话
            </button>
          </div>
          <Messages key={a.history.thread.id} assistant={a} />
          {a.busy ? (
            <div className="flex shrink-0 justify-end border-t border-ink/8 p-2">
              <button type="button" className="action danger" onClick={a.stop}><Square size={14} />停止</button>
            </div>
          ) : <Composer assistant={a} />}
        </>
      )}
    </>
  );
}

const wideScreen = window.matchMedia("(min-width: 1200px)");
function subscribeScreen(onChange: () => void) {
  wideScreen.addEventListener("change", onChange);
  return () => wideScreen.removeEventListener("change", onChange);
}

interface Props {
  scope: string;
  userId: string;
  open: boolean;
  prepare: Ref<PrepareAssistant>;
  onStatus: (status: AssistantStatus) => void;
  onClose: () => void;
}

export function AssistantPanel({ scope, userId, open, prepare, onStatus, onClose }: Props) {
  // Keep requests and unsent input alive when the panel is hidden or the layout changes.
  const assistant = useAssistant(scope, userId, open);
  useImperativeHandle(prepare, () => assistant.prepare);
  const docked = useSyncExternalStore(subscribeScreen, () => wideScreen.matches);
  useEffect(() => onStatus(assistant.status), [onStatus, assistant.status]);
  if (!open) return null;
  const conversation = <Conversation assistant={assistant} />;
  if (!docked) {
    return <Panel layout="picker" title="AI 助手" onClose={onClose}>{conversation}</Panel>;
  }
  return (
    <aside
      aria-label="AI 助手"
      className="relative flex min-h-0 w-[clamp(22rem,29vw,31rem)] shrink-0 flex-col overflow-hidden border-l border-ink/10 bg-zinc-900/80"
    >
      <div className="flex shrink-0 items-center gap-2 border-b border-ink/8 py-1 pr-2 pl-4">
        <Sparkles size={17} className="text-emerald-400" />
        <h2 className="font-semibold">AI 助手</h2>
        <button type="button" aria-label="收起 AI 助手" className="action ml-auto px-2" onClick={onClose}>
          <X size={18} />
        </button>
      </div>
      {conversation}
    </aside>
  );
}
