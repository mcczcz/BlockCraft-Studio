import { AnalysisNotice } from "./AnalysisNotice.js";
import type { ValidationIssue } from "@mc-studio/bedrock";
import { findNodeAtLocation, parseTree, type ParseError } from "jsonc-parser";
import { ArrowUpRight, CheckCircle2, Download } from "lucide-react";
import { useMemo, useState } from "react";
import { useProjectStore } from "../store/projectStore.js";
import { ChangePreview, type ProposedChange } from "./ChangePreview.js";
import { TexturePanel } from "./TexturePanel.js";
import { issueCategory, proposeFix, quickFixLabel } from "./validationActions.js";
import { Panel } from "./Panel.js";
import { EditorAI } from "./assistant/EditorAI.js";

export function issueRange(content: string, issue: Pick<ValidationIssue, "pointer">) {
  const errors: ParseError[] = [];
  const root = parseTree(content, errors, { disallowComments: true });
  const error = errors[0];
  if (error) return { start: error.offset, end: error.offset + Math.max(error.length, 1) };
  const segments = (issue.pointer ?? "").split("/").slice(1);
  let node = root;
  for (const segment of segments) {
    if (!node) break;
    const key = segment.replace(/~1/g, "/").replace(/~0/g, "~");
    const next = findNodeAtLocation(node, [node.type === "array" ? Number(key) : key]);
    if (!next) break;
    node = next;
  }
  const target = node?.parent?.type === "property" ? node.parent.children?.[0] : node;
  const start = target?.offset ?? 0;
  return { start, end: start + (target === root ? 1 : (target?.length ?? 1)) };
}

interface Props {
  onClose: () => void;
  onLocate: (workspace: "files" | "languages" | "items" | "references") => void;
  onExport?: () => void;
}

export function ValidationPanel({ onClose, onLocate, onExport }: Props) {
  const validation = useProjectStore((s) => s.validation);
  const ready = useProjectStore((s) => s.analysisStatus === "ready");
  const snapshot = useProjectStore((s) => s.snapshot);
  const selectFile = useProjectStore((s) => s.selectFile);
  const selected = useProjectStore((s) => s.selectedPath);
  const namespace = useProjectStore((s) => s.namespace);
  const [scope, setScope] = useState<"all" | "error" | "warning">("all");
  const [currentOnly, setCurrentOnly] = useState(false);
  const [group, setGroup] = useState<"file" | "type">("file");
  const [preview, setPreview] = useState<ProposedChange>();
  const [texture, setTexture] = useState<string>();
  const [previousCount, setPreviousCount] = useState<number>();
  function afterRepair() {
    setPreviousCount(validation.issues.length);
    setPreview(undefined);
    setTexture(undefined);
  }
  const [failure, setFailure] = useState<{ issue: ValidationIssue; message: string }>();
  const counts = useMemo(() => {
    const errors = validation.issues.filter((issue) => issue.severity === "error");
    const warnings = validation.issues.filter((issue) => issue.severity === "warning");
    const groups = new Map<string, ValidationIssue[]>();
    for (const issue of [...errors, ...warnings]) {
      if (scope !== "all" && scope !== issue.severity) continue;
      if (currentOnly && selected && issue.path !== selected) continue;
      const key = group === "file" ? issue.path : issueCategory(issue);
      const list = groups.get(key) ?? [];
      list.push(issue);
      groups.set(key, list);
    }
    return { errors: errors.length, warnings: warnings.length, groups };
  }, [validation, scope, currentOnly, selected, group]);
  function fix(issue: ValidationIssue) {
    try {
      setFailure(undefined);
      setPreview(proposeFix(snapshot, namespace, issue));
    } catch (err) {
      setFailure({ issue, message: err instanceof Error ? err.message : String(err) });
    }
  }
  if (!ready) return (
    <Panel title={onExport ? "导出前检查" : "项目校验"} onClose={onClose}>
      <AnalysisNotice />
    </Panel>
  );
  const { errors, warnings, groups } = counts;
  return (
    <Panel title={onExport ? "导出前检查" : "项目校验"} onClose={onClose}>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4 [overflow-wrap:anywhere]">
        {previousCount !== undefined && (
          <p role="status" className="text-[13px] text-zinc-300">
            已重新校验 · 全项目问题数：{previousCount} → {validation.issues.length}
          </p>
        )}
        {!validation.issues.length ? (
          <p className="flex gap-2 text-emerald-300">
            <CheckCircle2 size={18} />
            行为包和资源包已通过校验。
          </p>
        ) : (
          <div>
            <strong>
              全项目：{errors} 个错误 · {warnings} 个警告
            </strong>
            <p className="mt-1 text-[13px] leading-relaxed text-zinc-400">
              {onExport && "导出的包可能无法正常加载。"}点击问题定位到源文件。修复前可预览变更。
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-[13px]">
              <select className="control w-auto" aria-label="筛选严重程度" value={scope}
                onChange={(event) => setScope(event.target.value as typeof scope)}>
                <option value="all">全部问题</option>
                <option value="error">只看错误</option>
                <option value="warning">只看警告</option>
              </select>
              <select className="control w-auto" aria-label="问题分组" value={group}
                onChange={(event) => setGroup(event.target.value as typeof group)}>
                <option value="file">按文件分组</option>
                <option value="type">按类型分组</option>
              </select>
              {selected && (
                <label title={selected}>
                  <input type="checkbox" checked={currentOnly} onChange={(event) => setCurrentOnly(event.target.checked)} /> 仅当前文件
                </label>
              )}
            </div>
            {!groups.size && <p className="mt-3 text-zinc-400">筛选范围内没有问题，其他问题仍计入项目校验。</p>}
          </div>
        )}
        {Array.from(groups, ([key, issues]) => (
          <section key={key} className="space-y-2">
            <h3 className="text-[13px] font-semibold text-zinc-300">{key} · {issues.length}</h3>
            {issues.map((issue, i) => {
              const entry = snapshot.files[issue.path];
              const action = quickFixLabel(issue.code);
              const icon = issue.code === "MISSING_TEXTURE_FILE" || issue.code === "MISSING_ICON_MAPPING";
              const destination = issue.code === "MISSING_LANGUAGE_REFERENCE" ? "languages"
                : issue.code === "ITEM_COMPONENT" ? "items"
                : issue.code.endsWith("_REFERENCE") ? "references" : undefined;
              return (
                <div key={issue.code + issue.path + i} className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-1">
                  <button
                    type="button"
                    disabled={entry?.kind !== "text"}
                    onClick={() => {
                      if (entry?.kind !== "text") return;
                      selectFile(issue.path, issueRange(entry.content, issue));
                      onLocate("files");
                    }}
                    className={`block w-full rounded-xl border p-3 text-left enabled:hover:border-current ${issue.severity === "error" ? "border-red-400/20 bg-red-400/5 text-red-300" : "border-amber-400/20 bg-amber-400/5 text-amber-300"}`}
                  >
                    <span className="flex items-start justify-between gap-2">
                      <span className="text-[13px]">
                        {issue.severity === "error" ? "错误" : "警告"} · {group === "file" ? issueCategory(issue) : issue.path}
                      </span>
                      {entry?.kind === "text" && <ArrowUpRight size={16} className="shrink-0" />}
                    </span>
                    <span className="mt-1 block text-zinc-200">{issue.message}</span>
                  </button>
                  <EditorAI
                    kind="validation"
                    path={issue.path}
                    detail={JSON.stringify({
                      category: issueCategory(issue),
                      description: issue.message,
                      pointer: issue.pointer ?? null,
                      code: issue.code,
                    })}
                    onLeave={onClose}
                  />
                  {(action || destination) && (
                    <div className="col-span-full flex flex-wrap gap-1">
                      {icon && (
                        <button type="button" className="action text-[13px]" onClick={() => setTexture(issue.path)}>
                          选择或上传贴图
                        </button>
                      )}
                      {action && (
                        <button type="button" className="action text-[13px] text-emerald-300" onClick={() => fix(issue)}>
                          {action} · 预览
                        </button>
                      )}
                      {destination && (
                        <button type="button" className="action text-[13px]" onClick={() => {
                          selectFile(issue.path);
                          onLocate(destination);
                        }}>
                          {destination === "languages" ? "补充翻译" : destination === "items" ? "编辑物品组件" : "查看引用关系"}
                        </button>
                      )}
                    </div>
                  )}
                  {failure?.issue === issue && <p role="alert" className="col-span-full text-[13px] text-red-300">{failure.message}</p>}
                </div>
              );
            })}
          </section>
        ))}
      </div>
      {texture && (
        <TexturePanel itemPath={texture} onClose={() => setTexture(undefined)} onSaved={afterRepair} />
      )}
      {preview && (
        <ChangePreview change={preview} action="修复" onClose={() => setPreview(undefined)} onApplied={afterRepair} />
      )}
      {onExport && (
        <div className="flex shrink-0 justify-end gap-2 border-t border-ink/8 p-4">
          <button type="button" className="action" onClick={onClose}>
            取消
          </button>
          <button
            type="button"
            className="action border border-amber-400/40 text-amber-300"
            onClick={onExport}
          >
            <Download size={16} />
            {validation.issues.length ? "仍然导出" : "导出"}
          </button>
        </div>
      )}
    </Panel>
  );
}
