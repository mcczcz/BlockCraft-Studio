import {
  TARGET_BEDROCK_VERSION,
  VirtualFileSystem,
  listRegisteredItems,
} from "@mc-studio/bedrock";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FolderPlus,
  Plus,
} from "lucide-react";
import { useMemo } from "react";
import { useProjectStore } from "../store/projectStore.js";
import { type Navigate, modules } from "../workspace.js";
import { ItemArt } from "./ItemArt.js";
import { EditorAI } from "./assistant/EditorAI.js";
import { summarizeItemStats } from "./itemSummary.js";
import { issueRange } from "./ValidationPanel.js";

const libraries = modules.filter(
  (m) => m.group === "content" || m.id === "textures" || m.id === "languages",
);

const accents: Record<string, string> = {
  items: "bg-emerald-400/12 text-emerald-300",
  blocks: "bg-sky-400/12 text-sky-300",
  entities: "bg-emerald-400/12 text-emerald-300",
  spawn_rules: "bg-rose-400/12 text-[var(--studio-rose)]",
  features: "bg-emerald-400/12 text-emerald-300",
  feature_rules: "bg-sky-400/12 text-sky-300",
  loot_tables: "bg-amber-400/12 text-amber-300",
  trading: "bg-emerald-400/12 text-emerald-300",
  recipes: "bg-violet-400/12 text-[var(--studio-violet)]",
  textures: "bg-rose-400/12 text-[var(--studio-rose)]",
  languages: "bg-sky-400/12 text-sky-300",
};

interface OverviewProps {
  paths: string[];
  navigate: Navigate;
  onNew: () => void;
  onResume: () => void;
  onValidation: () => void;
}

export function ProjectOverview({
  paths,
  navigate,
  onNew,
  onResume,
  onValidation,
}: OverviewProps) {
  const projectName = useProjectStore((s) => s.projectName);
  const namespace = useProjectStore((s) => s.namespace);
  const snapshot = useProjectStore((s) => s.snapshot);
  const selectFile = useProjectStore((s) => s.selectFile);
  const selectedPath = useProjectStore((s) => s.selectedPath);
  const validation = useProjectStore((s) => s.validation);
  const analysisStatus = useProjectStore((s) => s.analysisStatus);

  const icon = snapshot.files["RP/pack_icon.png"] ?? snapshot.files["BP/pack_icon.png"];
  const allItems = useMemo(
    () => listRegisteredItems(VirtualFileSystem.fromSnapshot(snapshot)),
    [snapshot],
  );
  const items = allItems.slice(0, 8);
  const selected = selectedPath && snapshot.files[selectedPath] ? selectedPath : null;
  const lastItem = allItems.find((item) => item.path === selected);
  const resumeName =
    lastItem?.displayNameZh || lastItem?.displayNameEn || selected?.split("/").pop();

  const { bpCount, rpCount } = useMemo(() => {
    let bp = 0;
    let rp = 0;
    for (const p of paths) {
      if (p.startsWith("BP/")) bp++;
      else if (p.startsWith("RP/")) rp++;
    }
    return { bpCount: bp, rpCount: rp };
  }, [paths]);

  const errorCount = validation.issues.filter((i) => i.severity === "error").length;
  const warningCount = validation.issues.length - errorCount;
  const issueByPath = useMemo(() => {
    const map = new Map<string, "error" | "warning">();
    for (const issue of validation.issues) {
      if (!issue.path) continue;
      if (issue.severity === "error" || !map.has(issue.path)) {
        map.set(issue.path, issue.severity === "error" ? "error" : "warning");
      }
    }
    return map;
  }, [validation.issues]);

  return (
    <div className="min-w-0 flex-1 overflow-y-auto">
      <div className="page @container space-y-5">
        <section className="surface flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3">
            {icon?.kind === "binary" && (
              <img
                className="size-11 shrink-0 rounded-lg border border-ink/10 object-contain [image-rendering:pixelated]"
                src={`data:image/png;base64,${icon.base64}`}
                alt=""
              />
            )}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate text-lg font-semibold tracking-tight sm:text-xl" title={projectName}>
                  {projectName}
                </h1>
                <code className="chip font-mono text-emerald-300" title={namespace}>
                  {namespace}
                </code>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-400">
                <span>Bedrock {TARGET_BEDROCK_VERSION}</span>
                <button
                  type="button"
                  className="tabular-nums transition-colors hover:text-zinc-100"
                  onClick={() => navigate("files")}
                >
                  共 {paths.length} 文件（BP {bpCount} · RP {rpCount}）
                </button>
                {analysisStatus === "ready" && (
                  <button
                    type="button"
                    onClick={onValidation}
                    className={`inline-flex items-center gap-1 transition-colors hover:underline ${
                      errorCount > 0
                        ? "text-red-300"
                        : warningCount > 0
                          ? "text-amber-300"
                          : "text-emerald-300"
                    }`}
                  >
                    {validation.issues.length === 0 ? (
                      <>
                        <CheckCircle2 size={13} />
                        校验通过
                      </>
                    ) : (
                      <>
                        <AlertCircle size={13} />
                        {errorCount > 0 && `${errorCount} 错误`}
                        {errorCount > 0 && warningCount > 0 && " · "}
                        {warningCount > 0 && `${warningCount} 警告`}
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className="action primary max-w-full"
              title={selected ?? undefined}
              onClick={selected ? onResume : () => navigate("items", "create")}
            >
              {selected ? <ArrowRight size={15} /> : <Plus size={15} />}
              <span>{selected ? "继续编辑" : "新建物品"}</span>
              {selected && (
                <span className="max-w-28 truncate border-l border-current/25 pl-2 text-xs font-normal opacity-90">
                  {resumeName}
                </span>
              )}
            </button>
            <button type="button" onClick={onNew} className="action ghost-outline">
              <FolderPlus size={15} />
              新建项目
            </button>
            <EditorAI kind="project" />
          </div>
        </section>

        {analysisStatus === "ready" && validation.issues.length > 0 && (
          <section className="overflow-hidden rounded-xl border border-amber-400/25 bg-zinc-900">
            <div className="flex items-center justify-between gap-2 border-b border-ink/7 bg-amber-400/[0.05] px-3.5 py-2 text-xs">
              <span className="font-medium text-amber-300">
                待处理校验项 · {validation.issues.length}
              </span>
              <button
                type="button"
                className="text-zinc-300 hover:text-zinc-100 hover:underline"
                onClick={onValidation}
              >
                查看全部
              </button>
            </div>
            <div className="divide-y divide-ink/7">
              {validation.issues.slice(0, 3).map((issue, idx) => (
                <button
                  key={`${issue.path ?? "global"}-${idx}`}
                  type="button"
                  onClick={() => {
                    const entry = snapshot.files[issue.path];
                    if (entry?.kind === "text") {
                      selectFile(issue.path, issueRange(entry.content, issue));
                      navigate("files", "edit");
                    } else {
                      onValidation();
                    }
                  }}
                  className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs transition-colors hover:bg-ink/[0.03]"
                >
                  <span
                    className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium ${
                      issue.severity === "error"
                        ? "bg-red-500/15 text-red-300"
                        : "bg-amber-500/15 text-amber-300"
                    }`}
                  >
                    {issue.severity === "error" ? "错误" : "警告"}
                  </span>
                  {issue.path && (
                    <code className="max-w-52 shrink-0 truncate font-mono text-zinc-400">
                      {issue.path}
                    </code>
                  )}
                  <span className="min-w-0 flex-1 truncate text-zinc-200">{issue.message}</span>
                </button>
              ))}
            </div>
          </section>
        )}

        <section>
          <div className="mb-2.5 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-zinc-200">项目内容</h2>
            <span className="text-xs text-zinc-400">点击进入列表，右侧 + 快速新建</span>
          </div>
          <div className="grid grid-cols-2 gap-2.5 @md:grid-cols-3 @2xl:grid-cols-5">
            {libraries.map(({ id, label, icon: Icon, matches }) => {
              const name = id === "textures" ? "贴图" : label;
              const count = paths.filter(matches).length;
              const canCreate = id !== "languages";
              return (
                <div
                  key={id}
                  className="surface-interactive group relative flex items-center gap-2.5 rounded-xl border border-ink/9 bg-zinc-900 p-2.5"
                >
                  <button
                    type="button"
                    onClick={() => navigate(id)}
                    className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                  >
                    <span
                      className={`grid size-8 shrink-0 place-items-center rounded-lg ${accents[id] ?? "bg-ink/7 text-zinc-300"}`}
                    >
                      <Icon size={16} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs text-zinc-400">{name}</span>
                      <strong
                        className={`block text-base leading-snug font-semibold tabular-nums ${
                          count > 0 ? "text-zinc-100" : "text-zinc-500"
                        }`}
                      >
                        {count}
                      </strong>
                    </span>
                  </button>
                  {canCreate && (
                    <button
                      type="button"
                      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-emerald-500/12 hover:text-emerald-300"
                      aria-label={`新建${name}`}
                      title={`新建${name}`}
                      onClick={() => navigate(id, "create")}
                    >
                      <Plus size={15} />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {items.length > 0 && (
          <section>
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold text-zinc-200">物品速览</h2>
                <span className="chip tabular-nums">{allItems.length}</span>
              </div>
              {allItems.length > items.length && (
                <button
                  type="button"
                  className="inline-flex items-center gap-1 text-xs text-emerald-300 hover:underline"
                  onClick={() => navigate("items")}
                >
                  全部物品 <ArrowRight size={13} />
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 gap-3 @[20rem]:grid-cols-2 @xl:grid-cols-3 @3xl:grid-cols-4">
              {items.map((item) => {
                const name = item.displayNameZh || item.displayNameEn || item.identifier;
                const stats = summarizeItemStats(item);
                const severity = issueByPath.get(item.path);
                return (
                  <button
                    key={item.path}
                    type="button"
                    title={item.identifier}
                    className="surface-interactive flex min-w-0 flex-col overflow-hidden rounded-xl border border-ink/9 bg-zinc-900 text-left"
                    onClick={() => {
                      selectFile(item.path);
                      navigate("items", item.parseError ? "code" : "edit");
                    }}
                  >
                    <ItemArt item={item} />
                    <div className="w-full space-y-1.5 p-2.5">
                      <div className="flex items-center gap-1.5">
                        <strong className="min-w-0 flex-1 truncate text-sm font-medium text-zinc-100">
                          {name}
                        </strong>
                        {(item.parseError || severity) && (
                          <AlertTriangle
                            size={13}
                            className={`shrink-0 ${
                              item.parseError || severity === "error"
                                ? "text-red-300"
                                : "text-amber-300"
                            }`}
                          />
                        )}
                      </div>
                      <code className="block truncate font-mono text-[11px] text-zinc-400">
                        {item.identifier}
                      </code>
                      {stats.length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {stats.map((stat) => (
                            <span key={stat} className="chip py-0 text-[10px] tabular-nums">
                              {stat}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
