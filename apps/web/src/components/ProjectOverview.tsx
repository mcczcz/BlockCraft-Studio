import { TARGET_BEDROCK_VERSION, VirtualFileSystem, listRegisteredItems } from "@mc-studio/bedrock";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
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
  singletonModules,
} from "../workspace.js";
import { ItemArt } from "./ItemArt.js";
import { WorkspaceShortcuts } from "./WorkspaceShortcuts.js";
import type { WorkspacePreferences } from "../store/workspacePreferences.js";
import { issueRange } from "./ValidationPanel.js";
import { EditorAI } from "./assistant/EditorAI.js";
import { summarizeItemStats } from "./itemSummary.js";

const bpCoreGroup = moduleGroups.find((g) => g.id === "bp_core") ?? {
  id: "bp_core" as const,
  label: "核心创作",
  pack: "bp" as const,
  core: true,
  entries: [],
};
const rpCoreGroup = moduleGroups.find((g) => g.id === "rp_core") ?? {
  id: "rp_core" as const,
  label: "核心资源",
  pack: "rp" as const,
  core: true,
  entries: [],
};

const bpAdvancedGroups = moduleGroups.filter((g) => g.pack === "bp" && !g.core);
const rpAdvancedGroups = moduleGroups.filter((g) => g.pack === "rp" && !g.core);
const sharedAdvancedGroups = moduleGroups.filter((g) => g.pack === "shared" && !g.core);
const allAdvancedGroups = [...bpAdvancedGroups, ...rpAdvancedGroups, ...sharedAdvancedGroups];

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
    for (const group of [bpCoreGroup, rpCoreGroup, ...allAdvancedGroups]) {
      for (const entry of group.entries) {
        map.set(entry.id, entry.id === "resources" ? rpCount : paths.filter(entry.matches).length);
      }
    }
    return map;
  }, [paths, rpCount]);

  const activeBpAdvanced = useMemo(
    () =>
      bpAdvancedGroups.flatMap((group) =>
        group.entries.filter((entry) => (counts.get(entry.id) ?? 0) > 0),
      ),
    [counts],
  );

  const activeRpAdvanced = useMemo(
    () =>
      rpAdvancedGroups.flatMap((group) =>
        group.entries.filter((entry) => (counts.get(entry.id) ?? 0) > 0),
      ),
    [counts],
  );

  const activeSharedAdvanced = useMemo(
    () =>
      sharedAdvancedGroups.flatMap((group) =>
        group.entries.filter((entry) => (counts.get(entry.id) ?? 0) > 0),
      ),
    [counts],
  );

  const totalAdvancedCount = useMemo(
    () => allAdvancedGroups.reduce((sum, group) => sum + group.entries.length, 0),
    [],
  );

  const filter = catalogQuery.trim().toLowerCase();
  const filteredCatalog = useMemo(() => {
    const scoped =
      catalogPack === "all"
        ? allAdvancedGroups
        : allAdvancedGroups.filter((group) => group.pack === catalogPack);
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

  function renderCoreCard(entry: WorkspaceModule) {
    const { id, label, icon: Icon } = entry;
    const name = id === "textures" ? "贴图" : label;
    const count = counts.get(id) ?? 0;
    const canCreate = canCreateModule(id);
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
            className={`grid size-8.5 shrink-0 place-items-center rounded-lg ${accentFor(entry)}`}
          >
            <Icon size={17} />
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
  }

  function renderActiveChips(entries: WorkspaceModule[]) {
    if (!entries.length) return null;
    return (
      <div className="mt-2.5 flex flex-wrap gap-1.5">
        {entries.map((entry) => {
          const { id, label, icon: Icon } = entry;
          const count = counts.get(id) ?? 0;
          return (
            <button
              key={id}
              type="button"
              onClick={() => navigate(id)}
              className="surface-interactive inline-flex items-center gap-1.5 rounded-lg border border-ink/8 bg-zinc-900/80 px-2.5 py-1.5 text-xs text-zinc-200"
            >
              <span
                className={`grid size-5 shrink-0 place-items-center rounded ${accentFor(entry)}`}
              >
                <Icon size={12} />
              </span>
              <span>{label}</span>
              <span className="rounded-full bg-ink/7 px-1.5 py-0.5 text-[10px] tabular-nums text-zinc-400">
                {count}
              </span>
            </button>
          );
        })}
      </div>
    );
  }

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
                <h1
                  className="truncate text-lg font-semibold tracking-tight sm:text-xl"
                  title={projectName}
                >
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

        <WorkspaceShortcuts preferences={preferences} open={open} navigate={navigate} search={search} />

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
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="rounded bg-emerald-400/15 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-300">
                BP
              </span>
              <h2 className="text-sm font-semibold text-zinc-200">行为包</h2>
              <span className="text-xs tabular-nums text-zinc-500">{bpCount} 文件</span>
            </div>
            <span className="text-xs text-zinc-400">玩法逻辑与内容 · 右侧 + 快速新建</span>
          </div>
          <div className="grid grid-cols-2 gap-2.5 @md:grid-cols-3">
            {bpCoreGroup.entries.map((entry) => renderCoreCard(entry))}
          </div>
          {renderActiveChips(activeBpAdvanced)}
        </section>

        <section>
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="rounded bg-sky-400/15 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-sky-300">
                RP
              </span>
              <h2 className="text-sm font-semibold text-zinc-200">资源包</h2>
              <span className="text-xs tabular-nums text-zinc-500">{rpCount} 文件</span>
            </div>
            <span className="text-xs text-zinc-400">美术、模型、音效与界面</span>
          </div>
          <div className="grid grid-cols-2 gap-2.5 @md:grid-cols-3">
            {rpCoreGroup.entries.map((entry) => renderCoreCard(entry))}
          </div>
          {renderActiveChips(activeRpAdvanced)}
        </section>

        {activeSharedAdvanced.length > 0 && (
          <section>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-zinc-400">双包通用</span>
              {activeSharedAdvanced.map((entry) => {
                const { id, label, icon: Icon } = entry;
                const count = counts.get(id) ?? 0;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => navigate(id)}
                    className="surface-interactive inline-flex items-center gap-1.5 rounded-lg border border-ink/8 bg-zinc-900/80 px-2.5 py-1.5 text-xs text-zinc-200"
                  >
                    <Icon size={13} className="text-zinc-400" />
                    <span>{label}</span>
                    <span className="rounded-full bg-ink/7 px-1.5 py-0.5 text-[10px] tabular-nums text-zinc-400">
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        )}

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
              <span className="text-sm font-semibold text-zinc-200">全部进阶与配置类型</span>
              <span className="chip tabular-nums">{totalAdvancedCount} 种</span>
            </div>
            <span className="shrink-0 text-xs text-zinc-400">
              {showCatalog ? "收起" : "按行为包 / 资源包展开"}
            </span>
          </button>
          {showCatalog && (
            <div className="space-y-4 border-t border-ink/8 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex gap-0.5 rounded-lg border border-ink/8 bg-ink/[0.03] p-0.5">
                  {(
                    [
                      ["all", "全部"],
                      ["bp", "行为包 BP"],
                      ["rp", "资源包 RP"],
                      ["shared", "双包通用"],
                    ] as const
                  ).map(([key, text]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setCatalogPack(key)}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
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
                <div className="relative min-w-44 flex-1 sm:max-w-xs">
                  <Search
                    size={14}
                    className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-zinc-400"
                  />
                  <input
                    type="search"
                    value={catalogQuery}
                    onChange={(e) => setCatalogQuery(e.target.value)}
                    placeholder="搜索模块，如 粒子、生物群系、声音、UI…"
                    aria-label="搜索进阶模块"
                    className="control min-h-8 w-full py-1 pl-8.5 text-xs"
                  />
                </div>
              </div>
              {filteredCatalog.length === 0 ? (
                <p className="py-6 text-center text-xs text-zinc-400">没有匹配的模块类型</p>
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
                          {group.pack === "bp" ? "BP" : group.pack === "rp" ? "RP" : "BP/RP"}
                        </span>
                        <h3 className="text-xs font-medium text-zinc-300">{group.label}</h3>
                      </div>
                      <div className="grid grid-cols-1 gap-2 @[22rem]:grid-cols-2 @lg:grid-cols-3 @3xl:grid-cols-4">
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
                                <span className="min-w-0 flex-1 truncate text-xs font-medium text-zinc-200">
                                  {label}
                                </span>
                                {count > 0 && (
                                  <span className="shrink-0 text-[11px] font-medium tabular-nums text-emerald-300">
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
      </div>
    </div>
  );
}
