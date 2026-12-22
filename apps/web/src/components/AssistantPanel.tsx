import type { ValidationResult, VfsSnapshot } from "@mc-studio/bedrock";
import { useEffect, useRef, useState } from "react";
import {
  Hammer,
  ScanSearch,
  Wrench,
  Palette,
  Send,
  Square,
  LoaderCircle,
  Check,
  RotateCcw,
} from "lucide-react";
import { useProjectStore } from "../store/projectStore.js";
import { Panel } from "./Panel.js";
import { SnapshotDiff, changedPaths } from "./SnapshotDiff.js";

const modes = {
  build: {
    label: "制作",
    icon: Hammer,
    example: "制作一把攻击力 12、耐久 900 的寒冰剑，绘制配套像素图标并添加合成配方。",
  },
  analyze: {
    label: "只读分析",
    icon: ScanSearch,
    example: "分析整个模组的内容、依赖和引用关系，列出最影响使用的问题与建议。",
  },
  repair: {
    label: "修复错误",
    icon: Wrench,
    example: "检查项目校验错误，修复可以确定原因的问题，保留原有玩法并说明未解决项。",
  },
  draw: {
    label: "绘制贴图",
    icon: Palette,
    example: "为当前物品绘制 16×16 透明像素图标，使用深色描边、蓝色渐变和白色高光，绑定到该物品。",
  },
};
const labels: Record<string, string> = {
  analyze_project: "分析项目",
  inspect_references: "追踪引用",
  list_files: "列出文件",
  search_files: "搜索项目",
  read_file: "读取文件",
  list_item_components: "查阅物品组件",
  list_stations: "查找工作站",
  validate_project: "校验项目",
  edit_file: "修订文件",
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
type Call = { name: string; target?: string; error?: string };
type Turn = { role: "user" | "assistant"; content: string; calls?: Call[] };
type Draft = {
  base: VfsSnapshot;
  result: VfsSnapshot;
  paths: string[];
  before: ValidationResult;
  after: ValidationResult;
};
type EventData =
  | { type: "tool"; call: Call }
  | { type: "result"; reply: string; snapshot: VfsSnapshot; validation: ValidationResult }
  | { type: "error"; error: string }
  | { type: "start" };

async function request(body: unknown, signal: AbortSignal, progress: (call: Call) => void) {
  const response = await fetch("/api/ai/assist", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/x-ndjson" },
    body: JSON.stringify(body),
    signal,
  });
  if (!response.ok || !response.body) {
    const data = await response.json().catch(() => null);
    throw new Error(data?.error ?? "请求失败，状态码 " + response.status);
  }
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let pending = "";
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    pending += value;
    let pos = pending.indexOf("\n");
    while (pos !== -1) {
      const event = JSON.parse(pending.slice(0, pos)) as EventData;
      pending = pending.slice(pos + 1);
      if (event.type === "error") throw new Error(event.error);
      if (event.type === "tool") progress(event.call);
      if (event.type === "result") return event;
      pos = pending.indexOf("\n");
    }
  }
  throw new Error("连接中断，请重试。");
}

export function useAssistant(projectId: string) {
  const [mode, setMode] = useState<keyof typeof modes>("build");
  const [prompt, setPrompt] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [calls, setCalls] = useState<Call[]>([]);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<Draft>();
  const [error, setError] = useState("");
  const current = useRef<AbortController | undefined>(undefined);
  function stop() {
    current.current?.abort();
    current.current = undefined;
    setBusy(false);
    setCalls([]);
  }
  function reset() {
    stop();
    setDraft(undefined);
    setTurns([]);
    setError("");
    setPrompt("");
    setMode("build");
  }
  useEffect(() => () => current.current?.abort(), []);
  useEffect(() => {
    reset();
  }, [projectId]);
  function prepareRepair(message: string) {
    setMode("repair");
    setError("");
    setPrompt(message);
  }
  function finish(apply: boolean) {
    if (!draft) return;
    const state = useProjectStore.getState();
    if (apply) {
      if (state.snapshot !== draft.base || state.projectId !== projectId) return;
      state.applySnapshot(draft.result);
    }
    setTurns((t) => [
      ...t,
      {
        role: "assistant",
        content: apply
          ? "用户已应用 " + draft.paths.length + " 个文件的修改，可在项目中撤销。"
          : "用户已放弃草稿，修改未写入。",
      },
    ]);
    setDraft(undefined);
    setError("");
  }
  async function submit() {
    const text = prompt.trim();
    if (!text || current.current) return;
    const state = useProjectStore.getState();
    if (state.projectId !== projectId || (draft && state.snapshot !== draft.base)) return;
    const controller = new AbortController();
    current.current = controller;
    setBusy(true);
    setCalls([]);
    setError("");
    const trace: Call[] = [];
    const snapshot = draft?.result ?? state.snapshot;
    const base = draft?.base ?? state.snapshot;
    try {
      const data = await request(
        {
          mode,
          prompt: text,
          namespace: state.namespace,
          selectedPath: state.selectedPath,
          snapshot,
          history: turns
            .slice(-10)
            .map((t) => ({ role: t.role, content: t.content.slice(0, 4000) })),
        },
        controller.signal,
        (call) => {
          if (current.current !== controller) return;
          trace.push(call);
          setCalls([...trace]);
        },
      );
      if (current.current !== controller || useProjectStore.getState().projectId !== projectId)
        return;
      const paths = changedPaths(base, data.snapshot);
      const changes = changedPaths(snapshot, data.snapshot);
      setDraft(
        paths.length
          ? {
              base,
              result: data.snapshot,
              paths,
              before: draft?.before ?? state.validation,
              after: data.validation,
            }
          : undefined,
      );
      setTurns((t) => [
        ...t,
        { role: "user", content: text },
        {
          role: "assistant",
          content:
            data.reply + (mode !== "analyze" && !changes.length ? "\n本轮没有文件变动。" : ""),
          calls: trace,
        },
      ]);
      setPrompt("");
    } catch (err) {
      if (current.current === controller)
        setError(err instanceof Error ? err.message : "请求失败，请重试。");
    } finally {
      if (current.current === controller) stop();
    }
  }
  return {
    busy,
    mode,
    setMode,
    prompt,
    setPrompt,
    turns,
    calls,
    draft,
    finish,
    prepareRepair,
    reset,
    submit,
    error,
    stop,
  };
}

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
function summary(v: ValidationResult) {
  const errors = v.issues.filter((i) => i.severity === "error").length;
  return errors + " 错误 · " + (v.issues.length - errors) + " 警告";
}
function Preview({ draft }: { draft: Draft }) {
  const images = draft.paths.filter((p) => p.endsWith(".png"));
  return (
    <section className="space-y-3 rounded-xl border border-ink/10 p-3">
      <div className="flex items-center gap-2">
        <h3 className="font-semibold">修改预览</h3>
        <span className="chip">待确认</span>
      </div>
      <div className="flex flex-wrap gap-2">
        {images.map((path) => {
          const image = draft.result.files[path];
          return (
            image?.kind === "binary" && (
              <figure key={path} className="w-28">
                <img
                  src={"data:image/png;base64," + image.base64}
                  className="alpha-board size-28 rounded-lg object-contain p-2 [image-rendering:pixelated]"
                  alt={path}
                />
                <figcaption className="mt-1 truncate text-xs" title={path}>
                  {path.split("/").pop()}
                </figcaption>
              </figure>
            )
          );
        })}
      </div>
      <p className="text-xs text-zinc-400">
        校验变化　{summary(draft.before)} →{" "}
        <span className={draft.after.valid ? "text-emerald-300" : "text-red-300"}>
          {summary(draft.after)}
        </span>
      </p>
      {!!draft.after.issues.length && (
        <details className="text-xs">
          <summary className="cursor-pointer">查看草稿中的问题</summary>
          <div className="max-h-40 space-y-2 overflow-y-auto py-2">
            {draft.after.issues.map((issue, i) => (
              <p key={i} className={issue.severity === "error" ? "text-red-300" : "text-amber-300"}>
                <code>
                  {issue.path} {issue.pointer}
                </code>
                <br />
                {issue.message}
              </p>
            ))}
          </div>
        </details>
      )}
      <SnapshotDiff before={draft.base} after={draft.result} paths={draft.paths} />
    </section>
  );
}

export function AssistantPanel({
  assistant: a,
  onClose,
}: { assistant: ReturnType<typeof useAssistant>; onClose: () => void }) {
  const { selectedPath, validation, snapshot, namespace } = useProjectStore();
  const stale = a.draft && a.draft.base !== snapshot;
  const latest = useRef<HTMLDivElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    latest.current?.scrollIntoView({ block: "start" });
  }, [a.turns, a.busy, a.calls]);
  const example = modes[a.mode].example;
  return (
    <Panel layout="picker" title="AI 模组助手" onClose={onClose}>
      <div className="shrink-0 space-y-2 border-b border-ink/8 p-3">
        <div className="grid grid-cols-4 gap-1">
          {(Object.keys(modes) as (keyof typeof modes)[]).map((key) => {
            const { label, icon: Icon } = modes[key];
            return (
              <button
                key={key}
                className="action min-w-0 flex-col px-1 text-xs sm:flex-row sm:text-sm"
                disabled={a.busy}
                type="button"
                aria-pressed={key === a.mode}
                onClick={() => a.setMode(key)}
              >
                <Icon size={16} />
                {label}
              </button>
            );
          })}
        </div>
        <div className="flex items-center gap-2 text-xs text-zinc-400">
          <span className="shrink-0">{summary(a.draft?.after ?? validation)}</span>
          <code className="ml-auto truncate" title={selectedPath ?? namespace}>
            {selectedPath ?? namespace}
          </code>
        </div>
      </div>
      <div
        className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 text-sm [overflow-wrap:anywhere]"
        aria-live="polite"
      >
        {!a.turns.length && !a.busy && (
          <div className="space-y-3 py-3">
            <h3 className="font-semibold">
              {a.mode === "analyze"
                ? "分析模式只能读取项目"
                : a.mode === "repair"
                  ? "从校验问题开始修复"
                  : a.mode === "draw"
                    ? "画一张透明像素贴图"
                    : "为当前模组制作内容"}
            </h3>
            <p className="text-zinc-400">
              助手可以读取项目文件、追踪资源引用和运行校验。修改会先生成草稿，确认后才写入项目。
            </p>
            <button
              type="button"
              className="block w-full rounded-xl border border-ink/10 bg-zinc-950/50 p-4 text-left leading-relaxed hover:border-emerald-400/60"
              onClick={() => {
                a.setPrompt(example);
                area.current?.focus();
              }}
            >
              <span className="mb-1 block text-xs text-emerald-300">填入示例</span>
              {example}
            </button>
          </div>
        )}
        {a.turns.map((t, i) => (
          <div
            key={i}
            ref={!a.busy && i === a.turns.length - 1 ? latest : undefined}
            className={
              t.role === "user"
                ? "ml-auto w-fit max-w-[92%] rounded-xl bg-emerald-400/10 px-4 py-2"
                : "space-y-2"
            }
          >
            {!!t.calls?.length && (
              <details className="rounded-lg bg-zinc-950/60 p-2">
                <summary className="cursor-pointer text-xs text-zinc-400">
                  工具记录 · {t.calls.length} 次调用
                  {t.calls.some((c) => c.error) ? " · 包含失败记录" : ""}
                </summary>
                <div className="pt-2">
                  <Trace calls={t.calls} />
                </div>
              </details>
            )}
            <p className="whitespace-pre-wrap leading-relaxed">{t.content}</p>
          </div>
        ))}
        {a.busy && (
          <div className="space-y-3" ref={latest}>
            <p className="ml-auto w-fit rounded-xl bg-emerald-400/10 px-4 py-2">{a.prompt}</p>
            <Trace calls={a.calls} />
            <p className="flex items-center gap-2 text-xs text-emerald-300">
              <LoaderCircle size={15} className="animate-spin" />
              {a.calls.length ? "正在整理工具结果…" : "正在读取项目并处理需求…"}
            </p>
          </div>
        )}
        {a.draft && <Preview draft={a.draft} />}
      </div>
      <div className="shrink-0 space-y-2 border-t border-ink/10 p-3">
        {a.error && (
          <p role="alert" className="max-h-20 overflow-auto break-all text-xs text-red-300">
            {a.error}
          </p>
        )}
        {a.draft && (
          <div className="flex flex-wrap items-center gap-2">
            <p className="min-w-32 flex-1 text-xs text-zinc-400">
              {stale
                ? "项目已变化，请放弃草稿后重新生成。"
                : "可继续调整草稿。一次应用全部修改，可撤销。"}
            </p>
            <button
              type="button"
              className="action text-xs"
              disabled={a.busy}
              onClick={() => a.finish(false)}
            >
              放弃草稿
            </button>
            <button
              type="button"
              className="action primary text-xs"
              disabled={!!stale || a.busy}
              onClick={() => a.finish(true)}
            >
              <Check size={15} />
              确认应用
            </button>
          </div>
        )}
        <form
          className="flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void a.submit();
          }}
        >
          <textarea
            ref={area}
            aria-label="发送给 AI 的需求"
            className="control min-w-0 flex-1 resize-none"
            rows={2}
            maxLength={4000}
            value={a.prompt}
            onChange={(e) => a.setPrompt(e.target.value)}
            disabled={a.busy || !!stale}
            placeholder={a.draft ? "继续调整这份草稿…" : example}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void a.submit();
              }
            }}
          />
          <div className="grid gap-1">
            {a.busy ? (
              <button type="button" className="action" onClick={a.stop}>
                <Square size={14} />
                停止
              </button>
            ) : (
              <button
                type="submit"
                className="action primary"
                disabled={!a.prompt.trim() || !!stale}
              >
                <Send size={15} />
                发送
              </button>
            )}
            {!a.busy && !a.draft && !!a.turns.length && (
              <button type="button" className="action text-xs" onClick={a.reset}>
                <RotateCcw size={13} />
                新对话
              </button>
            )}
          </div>
        </form>
      </div>
    </Panel>
  );
}
