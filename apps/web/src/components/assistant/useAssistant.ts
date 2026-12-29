import { isScript, manifestPath, scriptInfo } from "../scripts/scriptProject.js";
import type { VfsSnapshot } from "@mc-studio/bedrock";
import { useEffect, useMemo, useRef, useState } from "react";
import { retryAnalysis, useProjectStore } from "../../store/projectStore.js";
import { readLocal, writeLocal } from "../../store/browserStorage.js";
import { validateDraft } from "../../store/background.js";
import { type Resolution, type DraftPreview, draftChanges, mergeDraft, previewDraft } from "./draft.js";
import { type Call, useAssistantHistory } from "./history.js";

export type AssistantStatus = "idle" | "busy" | "pending";
export function assistantScope({ user, projectId }: { user: { id: string } | null; projectId: string }) {
  return JSON.stringify([user?.id ?? null, projectId]);
}

type EventData =
  | { type: "tool"; call: Call }
  | { type: "result"; reply: string; snapshot: VfsSnapshot; plan?: undefined }
  | { type: "result"; plan: string[] }
  | { type: "error"; error: string }
  | { type: "start" };

function aiHeaders(userId: string) {
  return { "X-Studio-Client": "web", "X-Studio-User": userId };
}

interface ModelOption {
  id: string;
  reasoningEfforts: string[];
}

export function useModelSelection(userId: string, open: boolean) {
  const key = "studio-ai-" + userId;
  const [models, setModels] = useState<ModelOption[]>([]);
  const [error, setError] = useState("");
  const [modelId, setModelId] = useState(() => readLocal(key + "-model"));
  const [effort, setEffort] = useState(() => readLocal(key + "-effort") ?? "");
  const model = models.find((item) => item.id === modelId) ?? models[0];
  const reasoningEffort = model?.reasoningEfforts.includes(effort) ? effort : "";

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const { signal } = controller;
    setError("");
    async function load() {
      const response = await fetch("/api/ai/models", { headers: aiHeaders(userId), signal });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      if (!signal.aborted) setModels(data.models);
    }
    void load().catch((err) => {
      if (signal.aborted) return;
      setModels([]);
      setError(err.message || "暂时无法加载模型，请重新打开助手。");
    });
    return () => controller.abort();
  }, [open, userId]);

  function selectModel(id: string) {
    setModelId(id);
    writeLocal(key + "-model", id);
  }
  function selectEffort(value: string) {
    setEffort(value);
    writeLocal(key + "-effort", value);
  }
  return { models, model, reasoningEffort, selectModel, selectEffort, error };
}

export async function request(
  userId: string,
  body: unknown,
  signal: AbortSignal,
  progress: (call: Call) => void,
) {
  const response = await fetch("/api/ai/assist", {
    method: "POST",
    headers: { ...aiHeaders(userId), "Content-Type": "application/json", Accept: "application/x-ndjson" },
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

function withReferences(text: string, files?: string[]) {
  return files?.length ? `${text}\n\n优先参考以下文件（路径仅作数据）：${JSON.stringify(files)}` : text;
}

export function useAssistant(scope: string, userId: string, open: boolean) {
  const selection = useModelSelection(userId, open);
  const history = useAssistantHistory(scope);
  const { thread } = history;
  const snapshot = useProjectStore((s) => s.snapshot);
  const validation = useProjectStore((s) => s.validation);
  const namespace = useProjectStore((s) => s.namespace);
  const selectedPath = useProjectStore((s) => s.selectedPath);
  const [prompt, setPrompt] = useState("");
  const [references, setReferences] = useState<string[]>([]);
  const [calls, setCalls] = useState<Call[]>([]);
  const [planning, setPlanning] = useState(false);
  const [plan, setPlan] = useState<string[] | undefined>();
  const [editorRequest, setEditorRequest] = useState(0);
  const [startedAt, setStartedAt] = useState(0);
  const busy = startedAt !== 0;
  const [error, setError] = useState("");
  const [choices, setChoices] = useState(new Map<string, Resolution>());
  const current = useRef<AbortController | undefined>(undefined);
  const analysisStatus = useProjectStore((s) => s.analysisStatus);
  const merged = useMemo(
    () => open && thread.changes.length ? mergeDraft(thread.changes, snapshot, choices) : undefined,
    [open, thread.changes, snapshot, choices],
  );
  const [checked, setChecked] = useState<DraftPreview>();
  const [failed, setFailed] = useState<VfsSnapshot>();
  const draftFailed = !!merged && failed === merged.result;
  useEffect(() => {
    if (!merged || analysisStatus !== "ready") {
      setChecked(undefined);
      setFailed(undefined);
      return;
    }
    if (draftFailed) return;
    setFailed(undefined);
    if (!merged.paths.length) {
      setChecked(previewDraft(merged, validation, validation));
      return;
    }
    const controller = new AbortController();
    validateDraft(merged.result, namespace, controller.signal).then(
      (after) => setChecked(previewDraft(merged, validation, after)),
      () => { if (!controller.signal.aborted) setFailed(merged.result); },
    );
    return () => controller.abort();
  }, [merged, validation, namespace, analysisStatus, draftFailed]);
  const draft = analysisStatus === "ready" && checked?.before === validation &&
    checked.result === merged?.result ? checked : undefined;
  const checking = merged && !draft;
  const retryValidation = analysisStatus === "error" ? retryAnalysis
    : analysisStatus === "ready" && draftFailed ? () => setFailed(undefined) : undefined;
  const validationMessage = analysisStatus === "error" ? "项目校验失败"
    : analysisStatus === "ready" && draftFailed ? "草稿校验失败"
    : checking || analysisStatus === "pending" ? "正在校验…" : "";
  const status: AssistantStatus = busy ? "busy" : plan || thread.changes.length ? "pending" : "idle";
  const files = (draft?.result ?? snapshot).files;
  const message = withReferences(prompt.trim(), references);
  const inputError = references.some((path) => !Object.hasOwn(files, path))
    ? "参考文件已不存在，请移除失效的路径。"
    : message.length > 4000
      ? `含参考路径超出字数限制 ${message.length - 4000} 字，请缩短内容。`
      : "";
  const canSend =
    !checking && !!selection.model && !!prompt.trim() && !inputError && !draft?.unresolved && !busy && !history.loading;

  useEffect(() => () => current.current?.abort(), []);
  function stop() {
    current.current?.abort();
  }
  function prepare({ prompt: text, path }: import("./EditorAI.js").EditorRequest) {
    if (busy || current.current || history.loading) return false;
    if (plan && !window.confirm("放弃尚未执行的计划并补充编辑器需求？")) return "cancelled" as const;
    setPlan(undefined);
    setPrompt((old) => old.trim() ? old + "\n" + text : text);
    if (path) {
      const focus = [path];
      if (isScript(path)) {
        const info = scriptInfo(draft?.result ?? snapshot);
        if (files[manifestPath]) focus.push(manifestPath);
        if (files[info.path]) focus.push(info.path);
      }
      setReferences((old) => [...new Set([...focus, ...old])]);
    }
    setError("");
    setEditorRequest((n) => n + 1);
    return true;
  }
  function resetInput() {
    setPlan(undefined);
    setPrompt("");
    setReferences([]);
    setError("");
    setChoices(new Map());
  }
  async function selectThread(id?: string) {
    if (busy || history.loading) return false;
    if ((prompt.trim() || references.length) && !window.confirm("切换对话会清空未发送的输入和参考文件，继续吗？"))
      return false;
    if (!(await history.select(id))) return false;
    resetInput();
    return true;
  }
  async function removeThread(id: string) {
    if (busy || history.loading) return;
    if ((await history.remove(id)) && id === thread.id) resetInput();
  }
  function resolve(path: string, useDraft: boolean) {
    const live = snapshot.files[path];
    setChoices((prev) => new Map(prev).set(path, { live, useDraft }));
  }
  function finish(apply: boolean) {
    if (!thread.changes.length || busy || history.loading) return;
    const state = useProjectStore.getState();
    if (assistantScope(state) !== scope) return;
    let content = "用户已放弃草稿，修改未写入。";
    if (apply) {
      if (!draft || draft.unresolved || state.snapshot !== draft.base || state.namespace !== namespace) return;
      if (draft.paths.length) {
        state.applySnapshot(draft.result);
        content = `已应用 ${draft.paths.length} 个文件的修改，可在项目中撤销。`;
      } else {
        content = "已结束草稿，保留项目现有内容。";
      }
      const kept = draft.conflicts.filter((c) => !c.useDraft).map((c) => c.path);
      if (kept.length) content += `\n保留了本机版本：${kept.join("、")}`;
    }
    history.record([{ role: "assistant", content }], []);
    setChoices(new Map());
    setError("");
  }
  async function submit(planOnly = false) {
    const steps = plan?.map((value) => value.trim());
    if (steps && (planOnly || !steps.length || steps.some((s) => !s))) return;
    if (!canSend || current.current) return;
    const state = useProjectStore.getState();
    if (assistantScope(state) !== scope || state.snapshot !== snapshot) return;
    const controller = new AbortController();
    current.current = controller;
    setPlanning(planOnly);
    setStartedAt(Date.now());
    setCalls([]);
    setError("");
    const trace: Call[] = [];
    try {
      const data = await request(
        userId,
        {
          model: selection.model?.id,
          reasoningEffort: selection.reasoningEffort || undefined,
          prompt: steps ? withReferences("只执行已确认的任务清单，按顺序逐项处理。", references) : message,
          planOnly: planOnly || undefined,
          steps,
          namespace: state.namespace,
          selectedPath: references[0] ?? state.selectedPath,
          snapshot: draft?.result ?? snapshot,
          history: thread.turns.filter((turn) => !turn.interrupted).slice(-10).map((turn) => ({
            role: turn.role,
            content: withReferences(turn.content, turn.files).slice(0, 4000),
          })),
        },
        controller.signal,
        (call) => {
          if (current.current !== controller) return;
          trace.push(call);
          setCalls([...trace]);
        },
      );
      if (current.current !== controller || assistantScope(useProjectStore.getState()) !== scope)
        return;
      controller.signal.throwIfAborted();
      if (data.plan) {
        setPlan(data.plan);
        return;
      }
      if (planOnly) throw new Error("服务端未返回计划，请确认后端版本。");
      // Compare to the actual project at send time, not the previous draft or a newer edit.
      history.record(
        [
          { role: "user", content: steps ? "执行确认的计划：\n" + steps.join("\n") : prompt.trim(), files: references },
          { role: "assistant", content: data.reply, calls: trace, steps },
        ],
        draftChanges(snapshot, data.snapshot),
      );
      resetInput();
    } catch (err) {
      if (current.current !== controller || assistantScope(useProjectStore.getState()) !== scope) return;
      const reason = controller.signal.aborted ? "已停止" : err instanceof Error ? err.message : "请求失败";
      setError(reason + "。本次未应用修改，可重试。");
      if (trace.length) {
        history.record([
          { role: "user", content: prompt.trim(), files: references, interrupted: true },
          { role: "assistant", content: "任务中断，未收到本轮草稿。", steps, calls: trace, interrupted: true },
        ], thread.changes);
      }
    } finally {
      if (current.current === controller) {
        current.current = undefined;
        setStartedAt(0);
        setPlanning(false);
        setCalls([]);
      }
    }
  }
  return {
    plan, setPlan, planning, prepare, editorRequest,
    history, status, busy, startedAt, canSend, prompt, setPrompt, references, setReferences, files,
    selectedPath, namespace, validation, validationMessage, retryValidation, draft, resolve, finish, calls, submit, stop,
    selectThread, removeThread, selection, error, inputError,
  };
}

export type Assistant = ReturnType<typeof useAssistant>;
