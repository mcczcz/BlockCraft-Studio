import { projectFormatVersion, VirtualFileSystem, listRegisteredItems } from "@mc-studio/bedrock";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Files,
  FolderPlus,
  Plus,
  Search,
} from "lucide-react";
import { useMemo, useState } from "react";
import { useProjectStore } from "../store/projectStore.js";
import {
  type GroupId,
  type Navigate,
  type PackKindId,
  type WorkspaceModule,
  canCreateModule,
  moduleGroups,
  modules,
  singletonModules,
} from "../workspace.js";
import { ItemArt } from "./ItemArt.js";
import { RecentEdits, WorkspaceShortcuts } from "./WorkspaceShortcuts.js";
import type { WorkspacePreferences } from "../store/workspacePreferences.js";
import { issueRange } from "./ValidationPanel.js";
import { EditorAI } from "./assistant/EditorAI.js";
import { summarizeItemStats } from "./itemSummary.js";

const moduleAccents: Record<string, string> = {
  items: "bg-emerald-400/12 text-emerald-300",
  blocks: "bg-sky-400/12 text-sky-300",
  entities: "bg-amber-400/12 text-amber-300",
  recipes: "bg-violet-400/12 text-[var(--studio-violet)]",
  loot_tables: "bg-amber-400/12 text-amber-300",
  trading: "bg-emerald-400/12 text-emerald-300",
  textures: "bg-rose-400/12 text-[var(--studio-rose)]",
  languages: "bg-sky-400/12 text-sky-300",
  resources: "bg-sky-400/12 text-sky-300",
};

const groupAccents: Record<GroupId, string> = {
  bp_core: "bg-emerald-400/12 text-emerald-300",
  bp_world: "bg-emerald-400/12 text-emerald-300",
  bp_gameplay: "bg-amber-400/12 text-amber-300",
  bp_config: "bg-emerald-400/12 text-emerald-300",
  rp_core: "bg-sky-400/12 text-sky-300",
  rp_models: "bg-sky-400/12 text-sky-300",
  rp_textures: "bg-rose-400/12 text-[var(--studio-rose)]",
  rp_effects: "bg-violet-400/12 text-[var(--studio-violet)]",
  rp_audio: "bg-violet-400/12 text-[var(--studio-violet)]",
  rp_ui: "bg-sky-400/12 text-sky-300",
  shared_config: "bg-ink/8 text-zinc-300",
  tools: "bg-ink/8 text-zinc-300",
};

function accentFor(entry: WorkspaceModule): string {
  return moduleAccents[entry.id] ?? groupAccents[entry.group];
}

interface OverviewProps {
  preferences: WorkspacePreferences;
  open: (path: string) => void;
  search: () => void;
  paths: string[];
  navigate: Navigate;
  onNew: () => void;
  onResume: () => void;
  onValidation: () => void;
}

export function ProjectOverview({ paths, navigate, onNew, onResume, onValidation, preferences, open, search }: OverviewProps) {
  const projectName = useProjectStore((s) => s.projectName);
  const namespace = useProjectStore((s) => s.namespace);
  const snapshot = useProjectStore((s) => s.snapshot);
  const selectFile = useProjectStore((s) => s.selectFile);
  const selectedPath = useProjectStore((s) => s.selectedPath);
  const validation = useProjectStore((s) => s.validation);
  const analysisStatus = useProjectStore((s) => s.analysisStatus);
  const [showCatalog, setShowCatalog] = useState(false);
  const [catalogPack, setCatalogPack] = useState<"all" | PackKindId>("all");
  const [catalogQuery, setCatalogQuery] = useState("");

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

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const entry of modules) {
      if (entry.id === "references") continue;
      map.set(entry.id, entry.id === "resources" ? rpCount : paths.filter(entry.matches).length);
    }
    return map;
  }, [paths, rpCount]);

  const filter = catalogQuery.trim().toLowerCase();
  const filteredCatalog = useMemo(() => {
    const scoped =
      catalogPack === "all"
        ? moduleGroups
        : moduleGroups.filter((group) => group.pack === catalogPack);
    if (!filter) return scoped;
    return scoped
      .map((group) => ({
        ...group,
        entries: group.entries.filter(
          (entry) =>
            entry.label.toLowerCase().includes(filter) ||
            entry.id.toLowerCase().includes(filter) ||
            group.label.toLowerCase().includes(filter),
        ),
      }))
      .filter((group) => group.entries.length > 0);
  }, [filter, catalogPack]);

  const errors = validation.issues.filter((i) => i.severity === "error");
  const errorCount = errors.length;
  const warningCount = validation.issues.length - errorCount;
  const pendingIssues = errors.length >= 3
    ? errors.slice(0, 3)
    : errors.concat(validation.issues.filter((i) => i.severity !== "error").slice(0, 3 - errorCount));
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
      <div className="page @container space-y-4 px-3 sm:px-5 lg:px-6">
        <section className="overflow-hidden rounded-2xl border border-ink/10 bg-zinc-900">
          <div className="grid items-center gap-4 bg-linear-to-r from-emerald-400/8 to-transparent p-4 @lg:p-5 @5xl:grid-cols-[minmax(0,1fr)_auto]">
            <div className="flex min-w-0 items-center gap-3 @lg:gap-4">
              {icon?.kind === "binary" ? (
                <img
                  className="size-12 shrink-0 rounded-xl border border-ink/10 object-contain [image-rendering:pixelated] @lg:size-14"
                  src={`data:image/png;base64,${icon.base64}`}
                  alt=""
                />
              ) : (
                <svg viewBox="0 0 48 48" className="size-12 shrink-0 @lg:size-14" aria-hidden="true">
                  <path fill="#906042" d="M3 12 24 23v23L3 35Z" />
                  <path fill="#684332" d="M45 12 24 23v23l21-11Z" />
                  <path fill="#bc8150" d="m6 24 6 3v5l-6-3Zm9 10 5 2.6v5L15 39Z" />
                  <path fill="#492f28" d="m28 32 6-3v6l-6 3Zm10-4 4-2v4l-4 2Z" />
                  <path fill="#239968" d="m3 12 21 11v9l-6-3v-4l-6-3v4l-5-2.5v-4l-4-2Z" />
                  <path fill="#116349" d="M45 12 24 23v9l6-3v-4l5-2.5v5l5-2.5v-5l5-2.5Z" />
                  <path fill="#55d990" d="M3 12 24 1l21 11-21 11Z" />
                  <path fill="#99f6ab" d="m9 12 6-3 6 3-6 3Zm13-6 4-2 4 2-4 2Z" />
                  <path fill="#34b879" d="m24 16 9-5 6 3-9 5Z" />
                </svg>
              )}
              <div className="min-w-0">
                <h1 className="truncate text-xl font-semibold tracking-tight @lg:text-2xl" title={projectName}>
                  {projectName}
                </h1>
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-zinc-400">
                  <code className="max-w-full truncate text-emerald-300" title={namespace}>
                    {namespace}
                  </code>
                  <span>最低引擎 {projectFormatVersion(snapshot)}</span>
                </div>
              </div>
            </div>
            <div className="grid min-w-0 grid-cols-2 gap-2 @[28rem]:flex">
              <button
                type="button"
                className="action primary col-span-2 min-w-0 @[28rem]:flex-auto"
                title={selected ?? undefined}
                onClick={selected ? onResume : () => navigate("items", "create")}
              >
                {selected ? <ArrowRight size={15} /> : <Plus size={15} />}
                <span>{selected ? "继续编辑" : "新建物品"}</span>
                {selected && (
                  <span className="min-w-0 max-w-28 truncate border-l border-current/25 pl-2 text-[13px] font-normal opacity-90">
                    {resumeName}
                  </span>
                )}
              </button>
              <button type="button" onClick={onNew} className="action ghost-outline">
                <FolderPlus size={15} />
                新建项目
              </button>
              <EditorAI kind="project" label="AI 辅助" />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 border-t border-ink/8 px-4 py-1 text-[13px] tabular-nums @lg:px-5">
            <button
              type="button"
              className="flex min-h-9 flex-wrap items-center gap-x-3 text-zinc-400 transition-colors hover:text-ink"
              onClick={() => navigate("files")}
            >
              <span className="inline-flex items-center gap-1.5 font-medium text-zinc-200">
                <Files size={15} /> 共 {paths.length} 个文件
              </span>
              <span>BP {bpCount}</span>
              <span>RP {rpCount}</span>
            </button>
            {analysisStatus === "ready" && (
              <button
                type="button"
                onClick={onValidation}
                className={`ml-auto inline-flex items-center gap-1.5 transition-colors hover:underline ${
                  errorCount > 0
                    ? "text-red-300"
                    : warningCount > 0
                      ? "text-amber-300"
                      : "text-emerald-300"
                }`}
              >
                {validation.issues.length === 0 ? (
                  <>
                    <CheckCircle2 size={15} />
                    校验通过
                  </>
                ) : (
                  <>
                    <AlertCircle size={15} />
                    {errorCount > 0 && `${errorCount} 错误`}
                    {errorCount > 0 && warningCount > 0 && " · "}
                    {warningCount > 0 && `${warningCount} 警告`}
                  </>
                )}
              </button>
            )}
          </div>
        </section>

        <div className="grid grid-cols-1 gap-4 @4xl:grid-cols-[minmax(0,3fr)_minmax(19rem,2fr)]">
          <RecentEdits recent={preferences.recent} open={open} navigate={navigate} search={search} />
          <WorkspaceShortcuts preferences={preferences} navigate={navigate} accentFor={accentFor} />
        </div>

        {analysisStatus === "ready" && validation.issues.length > 0 && (
          <section className="overflow-hidden rounded-xl border border-amber-400/25 bg-zinc-900">
            <div className="flex items-center justify-between gap-2 border-b border-ink/7 bg-amber-400/[0.05] px-3.5 py-2 text-[13px]">
              <span className="font-medium text-amber-300">
                待处理 · {errorCount} 个错误 · {warningCount} 个警告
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
              {pendingIssues.map((issue, idx) => (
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
                  className="grid w-full grid-cols-[auto_minmax(0,1fr)] items-center gap-x-2.5 gap-y-1 px-3.5 py-2 text-left text-sm transition-colors hover:bg-ink/[0.03]"
                >
                  <span
                    className={`rounded px-1.5 py-0.5 text-[13px] font-medium ${
                      issue.severity === "error"
                        ? "bg-red-500/15 text-red-300"
                        : "bg-amber-500/15 text-amber-300"
                    }`}
                  >
                    {issue.severity === "error" ? "错误" : "警告"}
                  </span>
                  {issue.path && (
                    <code className="col-start-2 row-start-2 truncate font-mono text-[13px] text-zinc-400">
                      {issue.path}
                    </code>
                  )}
                  <span className="col-start-2 row-start-1 line-clamp-2 [overflow-wrap:anywhere] text-zinc-200">{issue.message}</span>
                </button>
              ))}
            </div>
          </section>
        )}

        <section className="overflow-hidden rounded-xl border border-ink/9 bg-zinc-900">
          <button
            type="button"
            aria-expanded={showCatalog}
            onClick={() => setShowCatalog((open) => !open)}
            className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-ink/[0.03]"
          >
            <div className="flex min-w-0 items-center gap-2">
              {showCatalog ? (
                <ChevronDown size={16} className="shrink-0 text-zinc-400" />
              ) : (
                <ChevronRight size={16} className="shrink-0 text-zinc-400" />
              )}
              <span className="text-sm font-semibold text-zinc-200">完整模块目录</span>
              <span className="chip tabular-nums">{modules.length} 种</span>
            </div>
            <span className="shrink-0 text-[13px] text-zinc-400">
              {showCatalog ? "收起" : "展开"}
            </span>
          </button>
          {showCatalog && (
            <div className="space-y-4 border-t border-ink/8 p-4">
              <div className="flex flex-col gap-2 @2xl:flex-row @2xl:justify-between">
                <div className="grid grid-cols-2 gap-0.5 @[24rem]:flex rounded-lg border border-ink/8 bg-ink/[0.03] p-0.5">
                  {(
                    [
                      ["all", "全部"],
                      ["bp", "行为包 BP"],
                      ["rp", "资源包 RP"],
                      ["shared", "通用"],
                    ] as const
                  ).map(([key, text]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setCatalogPack(key)}
                      className={`rounded-md px-2.5 py-1 text-[13px] font-medium transition-colors ${
                        catalogPack === key
                          ? key === "rp"
                            ? "bg-sky-400/15 text-sky-300"
                            : "bg-emerald-400/15 text-emerald-300"
                          : "text-zinc-400 hover:text-zinc-200"
                      }`}
                    >
                      {text}
                    </button>
                  ))}
                </div>
                <div className="relative min-w-0 @2xl:w-72">
                  <Search
                    size={14}
                    className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-zinc-400"
                  />
                  <input
                    type="search"
                    value={catalogQuery}
                    onChange={(e) => setCatalogQuery(e.target.value)}
                    placeholder="搜索模块，如粒子、声音、UI…"
                    aria-label="搜索全部模块"
                    className="control min-h-8 w-full py-1 pl-8.5 text-[13px]"
                  />
                </div>
              </div>
              {filteredCatalog.length === 0 ? (
                <p className="py-6 text-center text-[13px] text-zinc-400">没有匹配的模块类型</p>
              ) : (
                <div className="space-y-4">
                  {filteredCatalog.map((group) => (
                    <div key={group.id} className="space-y-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                            group.pack === "bp"
                              ? "bg-emerald-400/15 text-emerald-300"
                              : group.pack === "rp"
                                ? "bg-sky-400/15 text-sky-300"
                                : "bg-ink/8 text-zinc-400"
                          }`}
                        >
                          {group.pack === "bp" ? "BP" : group.pack === "rp" ? "RP" : "通用"}
                        </span>
                        <h3 className="text-[13px] font-medium text-zinc-300">{group.label}</h3>
                      </div>
                      <div className="grid grid-cols-1 gap-2 @[26rem]:grid-cols-2 @2xl:grid-cols-3 @4xl:grid-cols-4">
                        {group.entries.map((entry) => {
                          const { id, label, icon: Icon } = entry;
                          const count = counts.get(id) ?? 0;
                          const canCreate = canCreateModule(id);
                          const isSingleton = singletonModules.has(id);
                          return (
                            <div
                              key={id}
                              className="surface-interactive flex items-center gap-2 rounded-lg border border-ink/8 bg-zinc-950/40 px-2.5 py-2"
                            >
                              <button
                                type="button"
                                onClick={() => navigate(id)}
                                className="flex min-w-0 flex-1 items-center gap-2 text-left"
                              >
                                <span
                                  className={`grid size-7 shrink-0 place-items-center rounded-md ${accentFor(entry)}`}
                                >
                                  <Icon size={14} />
                                </span>
                                <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-zinc-200">
                                  {label}
                                </span>
                                {count > 0 && (
                                  <span className="shrink-0 text-[13px] font-medium tabular-nums text-emerald-300">
                                    {count}
                                  </span>
                                )}
                              </button>
                              {canCreate && (
                                <button
                                  type="button"
                                  className="inline-flex size-6 shrink-0 items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-emerald-500/12 hover:text-emerald-300"
                                  aria-label={isSingleton ? `添加${label}条目` : `新建${label}`}
                                  title={isSingleton ? `新建或追加${label}` : `新建${label}`}
                                  onClick={() => navigate(id, "create")}
                                >
                                  <Plus size={14} />
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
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
                  className="inline-flex items-center gap-1 text-[13px] text-emerald-300 hover:underline"
                  onClick={() => navigate("items")}
                >
                  全部物品 <ArrowRight size={13} />
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 gap-3 @[19rem]:grid-cols-2 @xl:grid-cols-3 @3xl:grid-cols-4 @6xl:grid-cols-5">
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
                      <code className="block truncate font-mono text-[13px] text-zinc-400">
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
