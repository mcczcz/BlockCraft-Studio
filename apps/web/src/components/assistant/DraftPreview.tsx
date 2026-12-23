import type { ValidationResult } from "@mc-studio/bedrock";
import { GitMerge } from "lucide-react";
import { SnapshotDiff } from "../SnapshotDiff.js";
import type { DraftPreview } from "./draft.js";
import type { Assistant } from "./useAssistant.js";

export function summary(v: ValidationResult) {
  const errors = v.issues.filter((issue) => issue.severity === "error").length;
  return `${errors} 错误 · ${v.issues.length - errors} 警告`;
}

function IssueList({ issues }: { issues: ValidationResult["issues"] }) {
  return (
    <div className="max-h-40 space-y-2 overflow-y-auto py-2">
      {issues.map((issue, i) => (
        <p key={i} className={issue.severity === "error" ? "text-red-300" : "text-amber-300"}>
          <code>{issue.path} {issue.pointer}</code>
          <br />
          {issue.message}
        </p>
      ))}
    </div>
  );
}

export function Preview({ assistant: a, draft }: { assistant: Assistant; draft: DraftPreview }) {
  const addedIssues = [...draft.addedErrors, ...draft.addedWarnings];
  const conflicts = new Set(draft.conflicts.map((c) => c.path));
  const paths = draft.paths.filter((path) => !conflicts.has(path));
  const images = paths.filter((path) => path.endsWith(".png"));
  return (
    <section className="space-y-3 rounded-xl border border-ink/10 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <GitMerge size={16} className="text-emerald-300" />
        <h3 className="font-semibold">修改预览</h3>
        <span className="chip">{draft.unresolved ? "有冲突" : "待确认"}</span>
      </div>
      {draft.conflicts.map(({ path, after: proposed, useDraft }) => {
        // The original proposal stays visible even after choosing to keep the local file.
        const after = proposed ? { [path]: proposed } : {};
        return (
          <div key={path} className="space-y-2 rounded-lg border border-amber-400/25 p-2 text-xs">
            <p className="text-amber-300">双方都改了此文件。修改前是当前项目，修改后是 AI 草稿。</p>
            <SnapshotDiff before={draft.base} after={{ version: 1, files: after }} paths={[path]} />
            <div className="flex flex-wrap gap-1">
              <button
                type="button"
                className="action min-h-8 px-2 text-xs"
                disabled={a.busy}
                aria-pressed={useDraft === false}
                onClick={() => a.resolve(path, false)}
              >
                保留我的版本
              </button>
              <button
                type="button"
                className="action min-h-8 px-2 text-xs"
                disabled={a.busy}
                aria-pressed={useDraft === true}
                onClick={() => a.resolve(path, true)}
              >
                使用 AI 版本
              </button>
            </div>
          </div>
        );
      })}
      {!!images.length && (
        <div className="flex flex-wrap gap-2">
          {images.map((path) => {
            const image = draft.result.files[path];
            return image?.kind === "binary" && (
              <figure key={path} className="w-24">
                <img
                  src={`data:image/png;base64,${image.base64}`}
                  className="alpha-board size-24 rounded-lg object-contain p-2 [image-rendering:pixelated]"
                  alt={path}
                />
                <figcaption className="mt-1 truncate text-xs" title={path}>
                  {path.split("/").pop()}
                </figcaption>
              </figure>
            );
          })}
        </div>
      )}
      {!!paths.length && <SnapshotDiff before={draft.base} after={draft.result} paths={paths} />}
      {!draft.paths.length && <p className="text-xs text-zinc-400">当前选择不会更改项目文件。</p>}
      <p className="text-xs text-zinc-400">
        {draft.unresolved ? "暂按 AI 版本预检" : "校验变化"}　{summary(draft.before)} →{" "}
        <span className={draft.after.valid ? "text-emerald-300" : "text-red-300"}>
          {summary(draft.after)}
        </span>
      </p>
      <div className="text-xs">
        <p className="text-zinc-400">
          本次新增 {draft.addedErrors.length} 个错误、{draft.addedWarnings.length} 个警告
          ，已修复 {draft.fixedErrors.length} 个错误。
        </p>
        {!!addedIssues.length && <IssueList issues={addedIssues} />}
      </div>
      {!!draft.after.issues.length && (
        <details className="text-xs">
          <summary className="cursor-pointer">查看合并后的全部问题</summary>
          <IssueList issues={draft.after.issues} />
        </details>
      )}
    </section>
  );
}
