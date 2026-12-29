import { ImportPanel } from "./components/ImportPanel.js";
import { ScriptCheckPanel } from "./components/scripts/ScriptCheckPanel.js";
import { hasScripts, type ScriptBuild } from "./components/scripts/scriptBuild.js";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  CircleUserRound,
  Download,
  Monitor,
  Moon,
  Redo2,
  Search,
  Sparkles,
  Sun,
  Undo2,
  Upload,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Panel } from "./components/Panel.js";
import { EditorSession, useEditorTabs } from "./components/editorTabs.js";
import { EditorTabsBar } from "./components/EditorTabsBar.js";
import { ValidationPanel } from "./components/ValidationPanel.js";
import { HistoryPanel } from "./components/HistoryPanel.js";
import { AssistantPanel } from "./components/AssistantPanel.js";
import { EditorAIContext, type PrepareAssistant } from "./components/assistant/EditorAI.js";
import { assistantScope, type AssistantStatus } from "./components/assistant/useAssistant.js";
import { ProjectOverview } from "./components/ProjectOverview.js";
import { ProjectPanel } from "./components/ProjectPanel.js";
import { AccountPanel } from "./components/AccountPanel.js";
import { MobileNavigation, type NavigationMode, Sidebar } from "./components/WorkspaceNavigation.js";
import { readLocal, writeLocal } from "./store/browserStorage.js";
import { flushProject, saveConflictCopy, useProjectStore } from "./store/projectStore.js";
import { readLocation, rememberLocation } from "./store/editorLocation.js";
import { useWorkspacePreferences } from "./store/workspacePreferences.js";
import { toggleTheme, useTheme } from "./theme.js";
import { type Section, type WorkspaceId, modules } from "./workspace.js";

type Tool = "local" | "validation" | "projects" | "new" | "account" | "export" | "history" | "scriptExport";

export function App({ localOnly }: { localOnly: boolean }) {
  const [offline, setOffline] = useState(!navigator.onLine);
  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    window.addEventListener("offline", update);
    window.addEventListener("online", update);
    return () => {
      window.removeEventListener("offline", update);
      window.removeEventListener("online", update);
    };
  }, []);
  const selectedPath = useProjectStore((s) => s.selectedPath);
  const projectName = useProjectStore((s) => s.projectName);
  const namespace = useProjectStore((s) => s.namespace);
  const projectId = useProjectStore((s) => s.projectId);
  const user = useProjectStore((s) => s.user);
  const undo = useProjectStore((s) => s.undo);
  const redo = useProjectStore((s) => s.redo);
  const canUndo = useProjectStore((s) => s.past.length > 0);
  const canRedo = useProjectStore((s) => s.future.length > 0);
  const allPaths = useProjectStore((s) => s.paths);
  const [importFile, setImportFile] = useState<File>();
  const [exporting, setExporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const theme = useTheme();
  const [navigationMode, setNavigationMode] = useState<NavigationMode>(() =>
    readLocal("studio-navigation-mode") === "full" ? "full" : "common",
  );

  function changeNavigationMode(mode: NavigationMode) {
    setNavigationMode(mode);
    writeLocal("studio-navigation-mode", mode);
  }

  const scope = assistantScope({ user, projectId });
  const [assistantOpen, setAssistantOpen] = useState(false);
  const prepare = useRef<PrepareAssistant | null>(null);
  const openPickerRef = useRef<((kind: "files" | "commands" | "search") => void) | null>(null);
  const launchAssistant: PrepareAssistant = (request) => {
    if (!user) {
      // Close the editor or validation dialog before opening the account panel.
      queueMicrotask(() => setTool("account"));
      return true;
    }
    const ready = prepare.current?.(request);
    if (ready !== true) return ready ?? false;
    setAssistantOpen(true);
    return true;
  };
  const [aiStatus, setAiStatus] = useState<AssistantStatus>("idle");
  const aiBusy = aiStatus === "busy";
  const aiPending = aiStatus === "pending";

  const [tool, setTool] = useState<Tool | null>(null);
  const [notice, setNotice] = useState("");
  useEffect(() => {
    function historyKey(event: KeyboardEvent) {
      if (
        !(event.ctrlKey || event.metaKey) ||
        event.altKey ||
        document.querySelector("dialog[open]")
      )
        return;
      const key = event.key.toLowerCase();
      if (key !== "z" && key !== "y") return;
      const target = event.target;
      if (
        target instanceof Element &&
        (target.closest(".monaco-editor, [data-pixel-editor], input, textarea, select") ||
          (target instanceof HTMLElement && target.isContentEditable))
      )
        return;
      event.preventDefault();
      event.stopPropagation();
      if (key === "y" || event.shiftKey) redo();
      else undo();
    }
    window.addEventListener("keydown", historyKey, true);
    return () => window.removeEventListener("keydown", historyKey, true);
  }, [undo, redo]);
  const [page, setPage] = useState<{ id: WorkspaceId; section: Section }>({
    id: "overview",
    section: "list",
  });
  const [locateRevision, setLocateRevision] = useState(0);
  const active = modules.find((entry) => entry.id === page.id);
  useEffect(() => {
    if (
      selectedPath && active && active.id !== "references" && active.matches(selectedPath) &&
      (page.section === "edit" || page.section === "code")
    ) {
      rememberLocation({ user, projectId }, selectedPath, page);
    }
  }, [user, projectId, selectedPath, active, page]);
  const paths = useMemo(() => active ? allPaths.filter(active.matches) : allPaths, [allPaths, active]);
  function navigate(id: WorkspaceId, section: Section = "list") {
    setPage({ id, section });
  }
  const editorTabs = useEditorTabs(page.id, page.section, navigate);
  const preferences = useWorkspacePreferences();
  const searchProject = () => openPickerRef.current?.("files");
  function closeTool() {
    setTool(null);
  }
  function toggleAssistant() {
    if (!user) setTool("account");
    else setAssistantOpen((open) => !open);
  }
  function openProject(resume: boolean) {
    closeTool();
    const state = useProjectStore.getState();
    const path = state.selectedPath;
    if (!resume || !path || !Object.hasOwn(state.snapshot.files, path)) return navigate("overview");
    const location = readLocation(state);
    const last = location?.path === path ? location.page : undefined;
    const editor = modules.find((m) => m.id === last?.id && m.id !== "references" && m.matches(path));
    if (editor && (last?.section === "edit" || last?.section === "code")) {
      return navigate(editor.id, last.section);
    }
    const fallback = modules.find((m) => m.id !== "references" && m.matches(path));
    navigate(fallback?.id ?? "files", "edit");
  }
  async function handleExport(scripts?: ScriptBuild) {
    const { namespace, exportArchive, snapshot } = useProjectStore.getState();
    if (!scripts && hasScripts(snapshot)) {
      setTool("scriptExport");
      return;
    }
    if (scripts) closeTool();
    setExporting(true);
    try {
      const bytes = await exportArchive(scripts);
      const blob = new Blob([bytes], { type: "application/zip" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = namespace + ".mcaddon";
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setNotice("导出失败：" + (err instanceof Error ? err.message : String(err)));
    } finally {
      setExporting(false);
    }
  }

  const transfers = (close: () => void) => (
    <>
      <button
        type="button"
        className="action"
        onClick={() => {
          close();
          fileInputRef.current?.click();
        }}
      >
        <Upload size={17} />
        导入包
      </button>
      <ExportButton exporting={exporting} onExport={() => {
        close();
        const { validation, analysisStatus } = useProjectStore.getState();
        if (analysisStatus !== "ready" || validation.issues.length) setTool("export");
        else void handleExport();
      }} />
    </>
  );

  return (
    <EditorAIContext.Provider value={launchAssistant}>
    <div className="studio">
      <input
        ref={fileInputRef}
        type="file"
        accept=".mcaddon,.mcpack,.zip"
        className="hidden"
        onChange={(e) => {
          setImportFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <header className="studio-header">
        <div className="flex min-w-0 items-center gap-1 md:gap-2">
          <span className="hidden size-8 shrink-0 place-items-center md:grid">
            <svg width="20" height="22" viewBox="0 0 26 28" aria-hidden="true" className="shrink-0">
              <path fill="#4cdca6" d="M13 0 26 7 13 14 0 7Z" />
              <path fill="#13885e" d="M0 7 13 14V28L0 21Z" />
              <path fill="#0eb47b" d="M26 7 13 14V28L26 21Z" />
              <path fill="#fff" d="m6 7 7-3.7L20 7l-7 3.7Z" opacity=".7" />
            </svg>
          </span>
          <strong className="hidden whitespace-nowrap font-semibold text-base tracking-tight xl:block">
            MC Addon <span className="text-emerald-400">Studio</span>
          </strong>
          <button
            type="button"
            className="flex min-w-0 items-center gap-1.5 rounded-lg px-2 py-1 text-left transition-colors hover:bg-ink/7 lg:ml-2 lg:px-2.5"
            aria-label="项目管理"
            title={`${projectName} (${namespace}) · 切换或管理项目`}
            onClick={() => setTool("projects")}
          >
            <span className="min-w-0">
              <strong className="block truncate text-sm leading-tight text-zinc-100">
                {projectName}
              </strong>
              <SaveStatus namespace={namespace} />
            </span>
            <ChevronDown className="shrink-0 text-zinc-400" size={14} />
          </button>
        </div>
        {(canUndo || canRedo) && (
          <div className="flex shrink-0 items-center">
            <button
              type="button"
              className="action px-2 disabled:opacity-30"
              title="撤销 (Ctrl+Z)"
              aria-label="撤销"
              onClick={undo}
              disabled={!canUndo}
            >
              <Undo2 size={16} />
            </button>
            <button
              type="button"
              className="action px-2 disabled:opacity-30"
              title="重做 (Ctrl+Y)"
              aria-label="重做"
              onClick={redo}
              disabled={!canRedo}
            >
              <Redo2 size={16} />
            </button>
          </div>
        )}
        <div className="ml-auto flex shrink-0 items-center gap-0.5 md:gap-1">
          <button
            type="button"
            className="action ghost-outline hidden h-8 min-h-8 gap-2 px-2 text-[13px] text-zinc-400 md:inline-flex lg:px-2.5"
            title="项目搜索与快速打开 (Ctrl+P)"
            aria-label="项目搜索与快速打开"
            onClick={searchProject}
          >
            <Search size={14} />
            <span className="hidden lg:inline">快速打开</span>
            <kbd className="hidden rounded bg-ink/7 px-1 py-0.5 font-mono text-[10px] text-zinc-400 lg:inline">
              Ctrl+P
            </kbd>
          </button>
          {localOnly && (
            <button
              type="button"
              className="action px-2 text-amber-300"
              title="本机模式 · 修改仅保存在此浏览器"
              aria-label="本机模式"
              aria-haspopup="dialog"
              onClick={() => setTool("local")}
            >
              <Monitor size={17} />
            </button>
          )}
          <ValidationButton onOpen={() => setTool("validation")} />
          <span className="mx-0.5 hidden h-4 w-px bg-ink/10 md:block" aria-hidden="true" />
          <button
            type="button"
            className="action hidden md:inline-flex"
            aria-pressed={assistantOpen}
            title={user ? undefined : "登录后使用 AI 助手"}
            onClick={toggleAssistant}
          >
            <Sparkles size={16} className="text-emerald-400" />
            {aiBusy ? "生成中…" : aiPending ? "AI 待确认" : "AI 助手"}
          </button>
          <div className="hidden items-center gap-1 md:flex">{transfers(closeTool)}</div>
          <span className="mx-0.5 hidden h-4 w-px bg-ink/10 md:block" aria-hidden="true" />
          <button
            type="button"
            className="action hidden px-2 md:inline-flex"
            title={theme === "dark" ? "切换为白色背景" : "切换为黑色背景"}
            aria-label={theme === "dark" ? "切换为白色背景" : "切换为黑色背景"}
            onClick={toggleTheme}
          >
            {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
          </button>
          <button
            type="button"
            className="action px-2 text-sm"
            aria-label={user ? "账号与云端" : "登录"}
            title={user?.username ?? "登录"}
            onClick={() => setTool("account")}
          >
            <CircleUserRound size={16} className={user ? "text-emerald-300" : ""} />
            {user ? (
              <span className="hidden max-w-24 truncate xl:block">{user.username}</span>
            ) : (
              <span className="hidden min-[420px]:inline">登录</span>
            )}
          </button>
        </div>
      </header>
      {tool === "local" && (
        <Panel title="本机模式" layout="confirm" onClose={closeTool}>
          <div className="space-y-4 p-5">
            <p className="text-sm leading-relaxed text-zinc-300">
              仅显示此浏览器中的项目，修改不会同步到云端。
            </p>
            <button
              type="button"
              className="action primary w-full"
              onClick={() => void flushProject().then(() => window.location.reload()).catch(() => {})}
            >
              重试
            </button>
          </div>
        </Panel>
      )}
      {offline && !localOnly && (
        <div role="status" className="bg-amber-400/10 px-3 py-1 text-center text-[13px] text-amber-300">
          {user
            ? "网络已断开，请保留当前页面，恢复连接后确认云端保存状态。"
            : "网络已断开，游客项目仍可保存在本机。"}
        </div>
      )}
      <SaveError />
      <div className="flex min-h-0 flex-1">
        <Sidebar
          mode={navigationMode}
          onModeChange={changeNavigationMode}
          active={active}
          navigate={navigate}
          focused={
            page.section === "edit" ||
            page.section === "code" ||
            active?.id === "files" ||
            active?.id === "resources"
          }
        />
        <EditorSession.Provider value={editorTabs.session}>
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            <EditorTabsBar
              key={projectId}
              controller={editorTabs}
              navigate={navigate}
              openPickerRef={openPickerRef}
            />
            <main
              key={projectId}
              className="flex min-h-0 min-w-0 flex-1"
            >
              {active ? (
                <active.View
                  key={active.id === "languages" || active.id === "references"
                    ? `${active.id}:${locateRevision}`
                    : active.id}
                  module={active}
                  paths={paths}
                  section={page.section}
                  navigate={navigate}
                />
              ) : (
                <ProjectOverview
                  paths={paths}
                  preferences={preferences}
                  open={editorTabs.open}
                  search={searchProject}
                  navigate={navigate}
                  onNew={() => setTool("new")}
                  onResume={() => openProject(true)}
                  onValidation={() => setTool("validation")}
                />
              )}
            </main>
          </div>
        </EditorSession.Provider>
        {user && (
          <AssistantPanel
            key={scope}
            scope={scope}
            userId={user.id}
            prepare={prepare}
            open={assistantOpen}
            onStatus={setAiStatus}
            onClose={() => setAssistantOpen(false)}
          />
        )}
      </div>

      <MobileNavigation
        mode={navigationMode}
        onModeChange={changeNavigationMode}
        active={active}
        onSearch={searchProject}
        navigate={navigate}
        aiBusy={aiBusy}
        aiPending={aiPending}
        onAssistant={toggleAssistant}
        transfers={transfers}
        appearance={
          <button
            type="button"
            className="action justify-start"
            onClick={toggleTheme}
            aria-label={theme === "dark" ? "切换为白色背景" : "切换为黑色背景"}
          >
            {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
            {theme === "dark" ? "白色背景" : "黑色背景"}
          </button>
        }
      />
      {(tool === "projects" || tool === "new") && (
        <ProjectPanel
          initial={tool}
          onClose={closeTool}
          onOpen={openProject}
          onHistory={() => setTool("history")}
        />
      )}
      {tool === "history" && (
        <HistoryPanel key={projectId} onClose={closeTool} onRestore={() => openProject(false)} />
      )}
      {tool === "account" && <AccountPanel onClose={closeTool} />}
      {importFile && (
        <ImportPanel file={importFile} onClose={() => setImportFile(undefined)}
          onImported={() => openProject(false)} onError={setNotice} />
      )}
      {notice && (
        <Panel layout="confirm" title="文件传输" onClose={() => setNotice("")}>
          <p role="alert" className="break-words p-5 text-red-300">
            {notice}
          </p>
        </Panel>
      )}
      {tool === "scriptExport" && (
        <ScriptCheckPanel navigate={navigate} close={closeTool} onExport={handleExport} />
      )}
      {(tool === "validation" || tool === "export") && (
        <ValidationPanel
          onClose={closeTool}
          onLocate={(workspace) => {
            closeTool();
            if (workspace === "languages" || workspace === "references") {
              setLocateRevision((revision) => revision + 1);
            }
            navigate(workspace, "edit");
          }}
          onExport={
            tool === "export"
              ? () => {
                  closeTool();
                  handleExport();
                }
              : undefined
          }
        />
      )}
    </div>
    </EditorAIContext.Provider>
  );
}

function SaveStatus({ namespace }: { namespace: string }) {
  const saveStatus = useProjectStore((s) => s.saveStatus);
  const user = useProjectStore((s) => s.user);
  const statusText =
    saveStatus === "saved"
      ? user
        ? "已云端同步"
        : "本机已保存"
      : saveStatus === "pending"
        ? "保存中…"
        : "保存失败";
  return (
    <span className="flex items-center gap-1.5 text-[13px] leading-tight text-zinc-300">
      <code className="hidden max-w-28 truncate font-mono text-zinc-400 lg:inline">{namespace}</code>
      <span className="hidden text-zinc-600 lg:inline">·</span>
      <span
        className={`inline-flex items-center gap-1 truncate ${
          saveStatus === "error" ? "text-red-300" : ""
        }`}
      >
        <span
          aria-hidden="true"
          className={`size-1.5 shrink-0 rounded-full ${
            saveStatus === "saved"
              ? "bg-emerald-400"
              : saveStatus === "pending"
                ? "bg-amber-400"
                : "bg-red-400"
          }`}
        />
        {statusText}
      </span>
    </span>
  );
}

function SaveError() {
  const failed = useProjectStore((s) => s.saveStatus === "error");
  const saveError = useProjectStore((s) => s.saveError);
  const conflict = useProjectStore((s) => s.conflict);
  if (!failed) return null;
  return (
    <div
      role="alert"
      className="flex items-center justify-center gap-2 border-b border-red-500/25 bg-red-950/70 px-3 text-[13px] text-red-200 backdrop-blur-sm"
    >
      {saveError}
      <button
        className="action"
        type="button"
        onClick={() => void (conflict ? saveConflictCopy() : flushProject()).catch(() => {})}
      >
        {conflict ? "另存副本" : "重试"}
      </button>
    </div>
  );
}

function ExportButton({ exporting, onExport }: { exporting: boolean; onExport: () => void }) {
  const pending = useProjectStore((s) => s.analysisStatus === "pending");
  return (
    <button type="button" className="action ghost-outline" disabled={exporting || pending} onClick={onExport}>
      <Download size={17} />
      {exporting ? "正在导出…" : "导出"}
    </button>
  );
}

function ValidationButton({ onOpen }: { onOpen: () => void }) {
  const status = useProjectStore((s) => s.analysisStatus);
  const validation = useProjectStore((s) => s.validation);
  if (status !== "ready") return (
    <button type="button" className="action px-2 text-[13px]" onClick={onOpen}>
      {status === "pending" ? "校验中…" : "校验失败"}
    </button>
  );
  return (
    <button
      type="button"
      aria-label={validation.issues.length ? `查看校验结果，${validation.issues.length} 个问题` : "项目校验通过"}
      title="查看项目校验"
      className={`action gap-1.5 px-2 text-[13px] ${!validation.valid ? "text-red-300" : validation.issues.length ? "text-amber-300" : "text-zinc-400"}`}
      onClick={onOpen}
    >
      {!validation.issues.length ? (
        <>
          <CheckCircle2 size={17} className="text-emerald-300" />
          <span className="hidden lg:inline">校验通过</span>
        </>
      ) : (
        <>
          <AlertCircle size={17} />
          {validation.issues.length}<span className="hidden sm:inline">个{validation.valid ? "警告" : "问题"}</span>
        </>
      )}
    </button>
  );
}
