import { AlertTriangle, CheckCircle2, ChevronRight, Download, FileCode2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useProjectStore } from "../../store/projectStore.js";
import type { Navigate } from "../../workspace.js";
import { Panel } from "../Panel.js";
import { checkScripts, type ScriptBuild, type ScriptIssue } from "./scriptBuild.js";
import { isScript, runtimePath } from "./scriptProject.js";

interface Props {
  navigate: Navigate;
  close: () => void;
  onExport?: (build: ScriptBuild) => void;
}

function short(path: string) {
  return path.replace(/^BP\/scripts\//, "");
}

export function ScriptCheckPanel({ navigate, close, onExport }: Props) {
  const snapshot = useProjectStore((s) => s.snapshot);
  const [build, setBuild] = useState<ScriptBuild>();
  const [error, setError] = useState("");
  const [tab, setTab] = useState<"issues" | "files" | "output">("issues");
  const exportRef = useRef(onExport);
  exportRef.current = onExport;
  useEffect(() => {
    const controller = new AbortController();
    setBuild(undefined);
    setError("");
    checkScripts(snapshot, controller.signal).then((result) => {
      if (controller.signal.aborted) return;
      if (!result.issues.length && exportRef.current) return exportRef.current(result);
      setBuild(result);
      setTab(result.issues.length ? "issues" : "files");
    }).catch((e) => {
      if (!controller.signal.aborted) setError(e.message);
    });
    return () => controller.abort();
  }, [snapshot]);

  function open(path: string, range?: ScriptIssue["range"]) {
    close();
    useProjectStore.getState().selectFile(path, range);
    navigate(isScript(path) ? "scripts" : "files", "edit");
  }

  const errors = build?.issues.filter((issue) => issue.severity === "error").length ?? 0;
  return (
    <Panel title={onExport ? "导出前检查 · 脚本" : "脚本检查与依赖"} layout="picker" onClose={close}>
      {!build ? (
        <p className="p-5 text-sm" role="status">{error || "正在检查类型、编译脚本并分析入口依赖…"}</p>
      ) : (
        <>
          <div className="space-y-3 border-b border-ink/8 p-4">
            <div className="flex items-center gap-2 text-sm">
              {build.issues.length ? <AlertTriangle size={16} className="text-amber-300" /> :
                <CheckCircle2 size={16} className="text-emerald-300" />}
              {errors} 个错误 · {build.issues.length - errors} 个警告
              <span className="ml-auto text-xs text-zinc-400">
                从入口可达 {build.files.filter((f) => f.loaded).length} / {build.files.length}
              </span>
            </div>
            <div className="flex flex-wrap gap-1">
              {([["issues", "诊断", build.issues.length], ["files", "依赖关系", build.files.length],
                ["output", "编译预览", Object.keys(build.compiled).length]] as const).map(([id, label, count]) => (
                <button key={id} type="button" className="action text-xs" aria-pressed={tab === id}
                  onClick={() => setTab(id)}>{label} · {count}</button>
              ))}
            </div>
          </div>
          <div className="min-h-32 flex-1 space-y-2 overflow-auto p-4 text-sm">
            {tab === "issues" && (!build.issues.length ? <p>静态检查未发现问题。</p> :
              build.issues.map((issue, i) => (
                <button key={i} type="button" disabled={!snapshot.files[issue.path]}
                  className="block w-full space-y-1 break-words rounded-lg border border-ink/8 bg-zinc-950/50 p-3 text-left hover:border-ink/25"
                  onClick={() => open(issue.path, issue.range)}>
                  <code className="text-xs text-zinc-400">{short(issue.path)}
                    {issue.line && " · " + issue.line + " 行 " + issue.column + " 列"}</code>
                  <p className={issue.severity === "error" ? "text-red-300" : "text-amber-300"}>{issue.message}</p>
                </button>
              )))}
            {tab === "files" && build.files.map((file) => (
              <div key={file.path} className="space-y-1 rounded-lg border border-ink/8 p-3">
                <button type="button" className="flex items-center gap-2 break-all text-left font-mono hover:underline"
                  onClick={() => open(file.path)}>
                  <FileCode2 size={15} />{short(file.path)}
                  {file.path === build.entry && <span className="chip text-emerald-300">入口</span>}
                  {!file.loaded && <span className="chip text-amber-300">未追踪到</span>}
                </button>
                {file.imports.map((target) => (
                  <button type="button" key={target} disabled={!isScript(target)} onClick={() => open(target)}
                    className="ml-2 flex items-center gap-1 break-all text-left font-mono text-xs text-emerald-300 enabled:hover:underline disabled:text-zinc-400">
                    <ChevronRight size={12} />{short(target)}
                  </button>
                ))}
              </div>
            ))}
            {tab === "output" && (!Object.keys(build.compiled).length ?
              <p className="text-zinc-400">没有 TypeScript 编译结果。已有 JS 文件会原样导出。</p> :
              Object.entries(build.compiled).map(([path, code]) => (
                <details key={path} className="rounded-lg border border-ink/8 bg-zinc-950/50 p-3">
                  <summary className="cursor-pointer break-all font-mono text-xs">{short(path)} → {short(runtimePath(path))}</summary>
                  <pre className="mt-3 overflow-auto text-xs leading-5">{code}</pre>
                </details>
              )))}
          </div>
          <div className="flex flex-wrap items-center gap-3 border-t border-ink/8 p-4">
            <p className="min-w-48 flex-1 text-xs leading-5 text-zinc-400">
              {build.blocked ? "存在编译或输出路径错误，修复后才能导出。" :
                "静态检查无法确认游戏运行效果。项目保留 TS 源码，导出包只包含 JS。"}
            </p>
            <button type="button" className="action" onClick={close}>{onExport ? "返回编辑" : "关闭"}</button>
            {onExport && <button type="button" disabled={build.blocked} className="action primary"
              onClick={() => onExport(build)}><Download size={15} />仍然导出</button>}
          </div>
        </>
      )}
    </Panel>
  );
}
