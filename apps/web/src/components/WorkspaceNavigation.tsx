import {
  Blocks,
  ChevronDown,
  ChevronRight,
  Ellipsis,
  House,
  LayoutDashboard,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { useProjectStore } from "../store/projectStore.js";
import {
  type GroupId,
  type Navigate,
  type PackKindId,
  type WorkspaceId,
  type WorkspaceModule,
  canCreateModule,
  dualPackModules,
  moduleGroups,
  packs,
} from "../workspace.js";
import { Panel } from "./Panel.js";

export type NavigationMode = "common" | "full";

interface ModeProps {
  mode: NavigationMode;
  onModeChange: (mode: NavigationMode) => void;
}

interface NavigationProps extends ModeProps {
  active?: WorkspaceModule;
  navigate: Navigate;
}

type PackFilter = "all" | "bp" | "rp";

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

const toolsGroup = moduleGroups.find((g) => g.id === "tools") ?? {
  id: "tools" as const,
  label: "开发工具",
  pack: "shared" as const,
  core: true,
  entries: [],
};

const collapsibleGroupIds = new Set<GroupId>(moduleGroups.filter((g) => !g.core).map((g) => g.id));

const commonExtras = new Set<WorkspaceModule["id"]>([
  "spawn_rules",
  "manifests",
  "sound_definitions",
  "sound_events",
  "block_sounds",
]);

const commonGroups = moduleGroups
  .map((group) => {
    if (group.core || group.id === "rp_models") return group;
    return { ...group, entries: group.entries.filter((entry) => commonExtras.has(entry.id)) };
  })
  .filter((group) => group.entries.length > 0);

function packBadgeClass(pack: PackKindId) {
  if (pack === "bp") return "bg-emerald-400/15 text-emerald-300";
  if (pack === "rp") return "bg-sky-400/15 text-sky-300";
  return "bg-ink/8 text-zinc-400";
}

function useNavigationModules(mode: NavigationMode) {
  const paths = useProjectStore((s) => s.paths);
  const groups = mode === "full" ? moduleGroups : commonGroups;
  return useMemo(() => {
    const counts = new Map<string, number>();
    const groupCounts = new Map<GroupId, number>();
    let bpFiles = 0;
    let rpFiles = 0;
    for (const p of paths) {
      if (p.startsWith("BP/")) bpFiles++;
      else if (p.startsWith("RP/")) rpFiles++;
    }
    for (const group of groups) {
      let total = 0;
      for (const entry of group.entries) {
        if (entry.id === "references") continue;
        const count =
          entry.id === "files"
            ? paths.length
            : entry.id === "resources"
              ? rpFiles
              : paths.filter(entry.matches).length;
        counts.set(entry.id, count);
        if (entry.id !== "resources") total += count;
      }
      groupCounts.set(group.id, total);
    }
    return {
      groups,
      bpAdvancedGroups: groups.filter((group) => group.pack === "bp" && !group.core),
      rpAdvancedGroups: groups.filter((group) => group.pack === "rp" && !group.core),
      sharedConfigGroup: groups.find((group) => group.id === "shared_config"),
      counts,
      groupCounts,
      bpFiles,
      rpFiles,
    };
  }, [paths, groups]);
}

function ModeSwitch({ mode, onModeChange }: ModeProps) {
  return (
    <div
      role="group"
      aria-label="模块显示模式"
      className="grid grid-cols-2 gap-0.5 rounded-lg border border-ink/8 bg-ink/[0.03] p-0.5"
    >
      {(["common", "full"] as const).map((value) => (
        <button
          key={value}
          type="button"
          aria-pressed={mode === value}
          onClick={() => onModeChange(value)}
          className={`rounded-md py-1 text-[13px] font-medium transition-colors ${
            mode === value
              ? "bg-emerald-400/15 text-emerald-300"
              : "text-zinc-400 hover:text-zinc-200"
          }`}
        >
          {value === "common" ? "常用模式" : "完整模式"}
        </button>
      ))}
    </div>
  );
}

export function Sidebar({
  active,
  navigate,
  focused,
  mode,
  onModeChange,
}: NavigationProps & { focused: boolean }) {
  const {
    groups,
    bpAdvancedGroups,
    rpAdvancedGroups,
    sharedConfigGroup,
    counts,
    groupCounts,
    bpFiles,
    rpFiles,
  } = useNavigationModules(mode);
  const [collapsed, setCollapsed] = useState(false);
  const [expandedInEditor, setExpandedInEditor] = useState(false);
  const [packFilter, setPackFilter] = useState<PackFilter>("all");
  const [query, setQuery] = useState("");
  const [openGroups, setOpenGroups] = useState<Set<GroupId>>(() => new Set());
  const searchRef = useRef<HTMLInputElement>(null);
  const compact = focused ? !expandedInEditor : collapsed;
  const toggleLabel = compact ? "展开导航" : "折叠导航";

  useEffect(() => {
    if (active && collapsibleGroupIds.has(active.group)) {
      setOpenGroups((prev) => {
        if (prev.has(active.group)) return prev;
        const next = new Set(prev);
        next.add(active.group);
        return next;
      });
    }
  }, [active]);

  function expand(focusSearch = false) {
    if (focused) setExpandedInEditor(true);
    else setCollapsed(false);
    if (focusSearch) {
      requestAnimationFrame(() => searchRef.current?.focus());
    }
  }

  function toggleCompact() {
    if (focused) setExpandedInEditor((v) => !v);
    else setCollapsed((v) => !v);
  }

  function toggleGroup(id: GroupId) {
    setOpenGroups((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const filter = query.trim().toLowerCase();
  const filteredModules = useMemo(() => {
    if (!filter) return [];
    return groups.flatMap((group) => {
      if (packFilter !== "all" && group.pack !== "shared" && group.pack !== packFilter) return [];
      const matchesGroup =
        group.label.toLowerCase().includes(filter) ||
        packs[group.pack].label.toLowerCase().includes(filter);
      return group.entries.filter(
        (entry) =>
          matchesGroup ||
          entry.label.toLowerCase().includes(filter) ||
          entry.id.toLowerCase().includes(filter),
      );
    });
  }, [filter, packFilter, groups]);

  const activeAdvanced =
    active && collapsibleGroupIds.has(active.group) && counts.has(active.id) ? active : undefined;

  const toggleButton = (
    <button
      type="button"
      title={toggleLabel}
      aria-label={toggleLabel}
      aria-expanded={!compact}
      className="action min-h-8 px-2 text-zinc-400"
      onClick={toggleCompact}
    >
      {compact ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
    </button>
  );

  if (compact) {
    return (
      <nav aria-label="工作台导航" className="studio-sidebar w-14 items-center">
        <div className="flex w-full shrink-0 flex-col gap-0.5">
          <button
            type="button"
            title="项目概览"
            aria-label="项目概览"
            aria-pressed={!active}
            className="action nav-item min-h-8.5 w-full px-0"
            onClick={() => navigate("overview")}
          >
            <LayoutDashboard size={17} />
          </button>
          {toggleButton}
          <button
            type="button"
            title="搜索模块"
            aria-label="搜索模块"
            className="action min-h-8 w-full px-0 text-zinc-400"
            onClick={() => expand(true)}
          >
            <Search size={15} />
          </button>
        </div>
        <div className="mt-2 min-h-0 w-full flex-1 overflow-y-auto border-t border-ink/7 pt-2">
          <div className="space-y-0.5">
            <span className="block text-center font-mono text-[9px] font-semibold text-emerald-400/80">
              BP
            </span>
            {bpCoreGroup.entries.map(({ id, icon: Icon, label }) => {
              const count = counts.get(id);
              return (
                <button
                  key={id}
                  type="button"
                  title={`行为包 · ${count ? `${label} (${count})` : label}`}
                  aria-label={label}
                  aria-pressed={active?.id === id}
                  className="action nav-item min-h-8 w-full px-0"
                  onClick={() => navigate(id)}
                >
                  <Icon size={16} className="shrink-0" />
                </button>
              );
            })}
          </div>
          <div className="mt-2 space-y-0.5 border-t border-ink/7 pt-2">
            <span className="block text-center font-mono text-[9px] font-semibold text-sky-400/80">
              RP
            </span>
            {rpCoreGroup.entries.map(({ id, icon: Icon, label }) => {
              const count = counts.get(id);
              return (
                <button
                  key={id}
                  type="button"
                  title={`资源包 · ${count ? `${label} (${count})` : label}`}
                  aria-label={label}
                  aria-pressed={active?.id === id}
                  className="action nav-item min-h-8 w-full px-0"
                  onClick={() => navigate(id)}
                >
                  <Icon size={16} className="shrink-0" />
                </button>
              );
            })}
          </div>
          {activeAdvanced && (
            <div className="mt-2 border-t border-ink/7 pt-2">
              <button
                type="button"
                title={activeAdvanced.label}
                aria-label={activeAdvanced.label}
                aria-pressed
                className="action nav-item min-h-8 w-full px-0"
                onClick={() => navigate(activeAdvanced.id)}
              >
                <activeAdvanced.icon size={16} className="shrink-0" />
              </button>
            </div>
          )}
          <div className="mt-2 space-y-0.5 border-t border-ink/7 pt-2">
            {toolsGroup.entries.map(({ id, icon: Icon, label }) => {
              const count = counts.get(id);
              return (
                <button
                  key={id}
                  type="button"
                  title={count ? `${label} (${count})` : label}
                  aria-label={label}
                  aria-pressed={active?.id === id}
                  className="action nav-item min-h-8 w-full px-0"
                  onClick={() => navigate(id)}
                >
                  <Icon size={16} className="shrink-0" />
                </button>
              );
            })}
            <button
              type="button"
              title="展开导航"
              aria-label="展开导航"
              className="action min-h-8 w-full px-0 text-zinc-400"
              onClick={() => expand(false)}
            >
              <Ellipsis size={16} />
            </button>
          </div>
        </div>
      </nav>
    );
  }

  function renderCollapsibleGroup(group: (typeof moduleGroups)[number]) {
    const isOpen = openGroups.has(group.id);
    const total = groupCounts.get(group.id) ?? 0;
    const hasActive = active?.group === group.id;
    const countPillClass =
      group.pack === "rp"
        ? "bg-sky-400/12 text-sky-300"
        : group.pack === "bp"
          ? "bg-emerald-400/12 text-emerald-300"
          : "bg-ink/8 text-zinc-300";
    return (
      <div key={group.id}>
        <button
          type="button"
          aria-expanded={isOpen}
          className={`action min-h-8 w-full justify-start gap-1.5 px-2 text-[13px] ${
            hasActive ? "text-emerald-300" : "text-zinc-300"
          }`}
          onClick={() => toggleGroup(group.id)}
        >
          {isOpen ? (
            <ChevronDown size={14} className="shrink-0 text-zinc-500" />
          ) : (
            <ChevronRight size={14} className="shrink-0 text-zinc-500" />
          )}
          <span className="min-w-0 flex-1 truncate text-left font-medium">{group.label}</span>
          {total > 0 ? (
            <span
              className={`shrink-0 rounded-full px-1.5 py-0.5 text-[13px] font-medium tabular-nums ${countPillClass}`}
            >
              {total}
            </span>
          ) : (
            <span className="shrink-0 text-[13px] tabular-nums text-zinc-400">
              {group.entries.length}
            </span>
          )}
        </button>
        {isOpen && (
          <div className="mt-0.5 mb-1.5 ml-3 space-y-0.5 border-l border-ink/8 pl-1.5">
            {group.entries.map(({ id, icon: Icon, label }) => {
              const count = counts.get(id) ?? 0;
              const isDual = dualPackModules.has(id);
              return (
                <button
                  key={id}
                  type="button"
                  title={`${label}${isDual ? "（支持 BP/RP）" : ""}${count ? ` (${count})` : ""}`}
                  aria-label={label}
                  aria-pressed={active?.id === id}
                  className={`action nav-item min-h-7.5 w-full justify-start gap-2 px-2 text-[13px] ${
                    count > 0 || active?.id === id ? "" : "text-zinc-400"
                  }`}
                  onClick={() => navigate(id)}
                >
                  <Icon size={14} className="shrink-0" />
                  <span className="min-w-0 flex-1 truncate text-left">{label}</span>
                  {count > 0 && (
                    <span className="shrink-0 text-[13px] font-normal tabular-nums text-zinc-400">
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  return (
    <nav aria-label="工作台导航" className="studio-sidebar w-56 lg:w-60">
      <div className="shrink-0 space-y-2 pb-2">
        <div className="flex items-center gap-1">
          <button
            type="button"
            title="项目概览"
            aria-label="项目概览"
            aria-pressed={!active}
            className="action nav-item min-h-8.5 flex-1 justify-start gap-2 text-[13px]"
            onClick={() => navigate("overview")}
          >
            <LayoutDashboard size={17} />
            项目概览
          </button>
          {toggleButton}
        </div>
        <ModeSwitch mode={mode} onModeChange={onModeChange} />
        <div
          role="tablist"
          aria-label="按包筛选导航"
          className="grid grid-cols-3 gap-0.5 rounded-lg border border-ink/8 bg-ink/[0.03] p-0.5"
        >
          {(
            [
              ["all", "全部"],
              ["bp", "行为包"],
              ["rp", "资源包"],
            ] as const
          ).map(([key, text]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={packFilter === key}
              onClick={() => setPackFilter(key)}
              className={`rounded-md py-1 text-[13px] font-medium transition-colors ${
                packFilter === key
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
        <div className="relative">
          <Search
            size={13}
            className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-zinc-500"
          />
          <input
            ref={searchRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="筛选模块…"
            aria-label="筛选导航模块"
            className="control min-h-8 w-full py-1 pr-7 pl-7.5 text-[13px]"
          />
          {query && (
            <button
              type="button"
              aria-label="清空筛选"
              onClick={() => setQuery("")}
              className="absolute top-1/2 right-1.5 grid size-5 -translate-y-1/2 place-items-center rounded text-zinc-400 hover:bg-ink/10 hover:text-zinc-200"
            >
              <X size={12} />
            </button>
          )}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto pr-0.5">
        {filter ? (
          <div className="space-y-0.5 border-t border-ink/7 pt-2">
            {filteredModules.length > 0 ? (
              filteredModules.map(({ id, pack, icon: Icon, label }) => {
                const count = counts.get(id);
                return (
                  <button
                    key={id}
                    type="button"
                    title={count ? `${label} (${count})` : label}
                    aria-label={label}
                    aria-pressed={active?.id === id}
                    className="action nav-item min-h-8 w-full justify-start gap-2 text-[13px]"
                    onClick={() => {
                      navigate(id);
                      setQuery("");
                    }}
                  >
                    <Icon size={15} className="shrink-0" />
                    <span className="min-w-0 flex-1 truncate text-left">{label}</span>
                    <span
                      className={`shrink-0 rounded px-1 py-0.5 font-mono text-[9px] font-medium ${packBadgeClass(pack)}`}
                    >
                      {packs[pack].badge}
                    </span>
                    {typeof count === "number" && count > 0 && (
                      <span className="shrink-0 text-[13px] font-normal tabular-nums text-zinc-400">
                        {count}
                      </span>
                    )}
                  </button>
                );
              })
            ) : (
              <p className="px-2.5 py-4 text-center text-[13px] text-zinc-400">没有匹配的模块</p>
            )}
          </div>
        ) : (
          <>
            {packFilter !== "rp" && (
              <div className="space-y-0.5 border-t border-ink/7 pt-2">
                <div className="mb-1 flex items-center gap-1.5 px-2">
                  <span className="rounded bg-emerald-400/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-300">
                    BP
                  </span>
                  <h2 className="text-[13px] font-semibold text-zinc-200">行为包</h2>
                  <span className="ml-auto text-[13px] tabular-nums text-zinc-400">
                    {bpFiles} 文件
                  </span>
                </div>
                {bpCoreGroup.entries.map(({ id, icon: Icon, label }) => {
                  const count = counts.get(id);
                  return (
                    <button
                      key={id}
                      type="button"
                      title={count ? `${label} (${count})` : label}
                      aria-label={label}
                      aria-pressed={active?.id === id}
                      className="action nav-item min-h-8 w-full justify-start gap-2 text-[13px]"
                      onClick={() => navigate(id)}
                    >
                      <Icon size={15} className="shrink-0" />
                      <span className="min-w-0 flex-1 truncate text-left">{label}</span>
                      {typeof count === "number" && count > 0 && (
                        <span className="shrink-0 text-[13px] font-normal tabular-nums text-zinc-400">
                          {count}
                        </span>
                      )}
                    </button>
                  );
                })}
                <div className="pt-1">{bpAdvancedGroups.map(renderCollapsibleGroup)}</div>
              </div>
            )}

            {packFilter !== "bp" && (
              <div className="mt-2.5 space-y-0.5 border-t border-ink/7 pt-2.5">
                <div className="mb-1 flex items-center gap-1.5 px-2">
                  <span className="rounded bg-sky-400/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-sky-300">
                    RP
                  </span>
                  <h2 className="text-[13px] font-semibold text-zinc-200">资源包</h2>
                  <span className="ml-auto text-[13px] tabular-nums text-zinc-400">
                    {rpFiles} 文件
                  </span>
                </div>
                {rpCoreGroup.entries.map(({ id, icon: Icon, label }) => {
                  const count = counts.get(id);
                  return (
                    <button
                      key={id}
                      type="button"
                      title={count ? `${label} (${count})` : label}
                      aria-label={label}
                      aria-pressed={active?.id === id}
                      className="action nav-item min-h-8 w-full justify-start gap-2 text-[13px]"
                      onClick={() => navigate(id)}
                    >
                      <Icon size={15} className="shrink-0" />
                      <span className="min-w-0 flex-1 truncate text-left">{label}</span>
                      {typeof count === "number" && count > 0 && (
                        <span className="shrink-0 text-[13px] font-normal tabular-nums text-zinc-400">
                          {count}
                        </span>
                      )}
                    </button>
                  );
                })}
                <div className="pt-1">{rpAdvancedGroups.map(renderCollapsibleGroup)}</div>
              </div>
            )}

            <div className="mt-2.5 space-y-0.5 border-t border-ink/7 pt-2.5">
              <div className="mb-1 flex items-center justify-between px-2">
                <h2 className="text-[13px] font-medium tracking-wide text-zinc-400">通用与工具</h2>
                {groups.some((group) => openGroups.has(group.id)) && (
                  <button
                    type="button"
                    className="text-[13px] text-zinc-400 transition-colors hover:text-zinc-200"
                    onClick={() => setOpenGroups(new Set())}
                  >
                    全部收起
                  </button>
                )}
              </div>
              {sharedConfigGroup && renderCollapsibleGroup(sharedConfigGroup)}
              {toolsGroup.entries.map(({ id, icon: Icon, label }) => {
                const count = counts.get(id);
                return (
                  <button
                    key={id}
                    type="button"
                    title={count ? `${label} (${count})` : label}
                    aria-label={label}
                    aria-pressed={active?.id === id}
                    className="action nav-item min-h-8 w-full justify-start gap-2 text-[13px]"
                    onClick={() => navigate(id)}
                  >
                    <Icon size={15} className="shrink-0" />
                    <span className="min-w-0 flex-1 truncate text-left">{label}</span>
                    {typeof count === "number" && count > 0 && (
                      <span className="shrink-0 text-[13px] font-normal tabular-nums text-zinc-400">
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </>
        )}
      </div>
    </nav>
  );
}

interface MobileProps extends NavigationProps {
  onSearch: () => void;
  aiBusy: boolean;
  aiPending: boolean;
  onAssistant: () => void;
  transfers: (close: () => void) => ReactNode;
  appearance?: ReactNode;
}

export function MobileNavigation({
  active,
  mode,
  onModeChange,
  onSearch,
  navigate,
  aiBusy,
  aiPending,
  onAssistant,
  transfers,
  appearance,
}: MobileProps) {
  const { bpAdvancedGroups, rpAdvancedGroups, sharedConfigGroup, counts, groupCounts } =
    useNavigationModules(mode);
  const [menu, setMenu] = useState<"bp" | "rp" | "tools" | null>(null);
  const [query, setQuery] = useState("");
  const [openGroup, setOpenGroup] = useState<GroupId | null>(null);

  function closeMenu() {
    setMenu(null);
    setQuery("");
  }

  function open(id: WorkspaceId, create = false) {
    closeMenu();
    navigate(id, create ? "create" : "list");
  }

  function openPackSheet(pack: "bp" | "rp") {
    setQuery("");
    setOpenGroup(
      active && active.pack === pack && collapsibleGroupIds.has(active.group) ? active.group : null,
    );
    setMenu(pack);
  }

  const filter = query.trim().toLowerCase();

  const tabs = [
    {
      id: "overview",
      label: "首页",
      icon: House,
      selected: !active,
      click: () => open("overview"),
    },
    {
      id: "bp",
      label: "行为包",
      icon: Blocks,
      selected: active?.pack === "bp",
      click: () => openPackSheet("bp"),
    },
    {
      id: "rp",
      label: "资源包",
      icon: Palette,
      selected: active?.pack === "rp",
      click: () => openPackSheet("rp"),
    },
    {
      id: "ai",
      label: aiBusy ? "生成中" : aiPending ? "待确认" : "AI",
      icon: Sparkles,
      selected: false,
      click: onAssistant,
    },
    {
      id: "tools",
      label: "更多",
      icon: Ellipsis,
      selected: active?.pack === "shared",
      click: () => setMenu("tools"),
    },
  ];

  const sheetTitle =
    menu === "bp" ? "行为包（BP）" : menu === "rp" ? "资源包（RP）" : "通用配置与工具";

  const activeCoreGroup = menu === "bp" ? bpCoreGroup : rpCoreGroup;
  const activeAdvancedGroups = menu === "bp" ? bpAdvancedGroups : rpAdvancedGroups;

  return (
    <>
      <nav
        aria-label="底部导航"
        className="studio-footer grid shrink-0 grid-cols-5 border-t border-ink/8 bg-zinc-900 md:hidden"
      >
        {tabs.map(({ id, label, icon: Icon, selected, click }) => (
          <button
            type="button"
            key={id}
            onClick={click}
            aria-current={selected ? "page" : undefined}
            className={`relative flex flex-col items-center justify-center gap-1 py-2 text-[13px] transition-colors ${selected ? "font-semibold text-emerald-300" : "text-zinc-400 hover:text-zinc-200"}`}
          >
            {selected && <span className="absolute top-0 h-0.5 w-8 rounded-full bg-emerald-400" />}
            <Icon size={20} strokeWidth={selected ? 2.4 : 1.8} />
            {label}
          </button>
        ))}
      </nav>
      {menu && (
        <Panel layout="sheet" title={sheetTitle} onClose={closeMenu}>
          <div className="space-y-3 overflow-y-auto p-3">
            <ModeSwitch mode={mode} onModeChange={onModeChange} />
            {(menu === "bp" || menu === "rp") && (
              <>
                <div className="relative">
                  <Search
                    size={15}
                    className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-zinc-400"
                  />
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={`搜索${menu === "bp" ? "行为包" : "资源包"}模块…`}
                    aria-label="搜索模块"
                    className="control w-full pl-9"
                  />
                </div>
                {filter ? (
                  <div className="space-y-1.5">
                    {[activeCoreGroup, ...activeAdvancedGroups]
                      .flatMap((g) => g.entries)
                      .filter(
                        (e) =>
                          e.label.toLowerCase().includes(filter) ||
                          e.id.toLowerCase().includes(filter),
                      )
                      .map(({ id, icon: Icon, label }) => {
                        const count = counts.get(id) ?? 0;
                        return (
                          <div key={id} className="flex gap-2">
                            <button
                              type="button"
                              className="action flex-1 justify-start"
                              aria-pressed={active?.id === id}
                              onClick={() => open(id)}
                            >
                              <Icon size={18} />
                              <span className="min-w-0 flex-1 truncate text-left">{label}</span>
                              {count > 0 && (
                                <span className="text-[13px] tabular-nums text-zinc-400">{count}</span>
                              )}
                            </button>
                            {canCreateModule(id) && (
                              <button
                                type="button"
                                className="action px-3 text-emerald-300"
                                aria-label={`新建${label}`}
                                onClick={() => open(id, true)}
                              >
                                <Plus size={17} />
                              </button>
                            )}
                          </div>
                        );
                      })}
                  </div>
                ) : (
                  <>
                    <div className="space-y-1.5">
                      <h3 className="px-1 text-[13px] font-medium text-zinc-400">
                        {activeCoreGroup.label}
                      </h3>
                      {activeCoreGroup.entries.map(({ id, icon: Icon, label }) => {
                        const count = counts.get(id) ?? 0;
                        return (
                          <div key={id} className="flex gap-2">
                            <button
                              type="button"
                              className="action flex-1 justify-start"
                              aria-pressed={active?.id === id}
                              onClick={() => open(id)}
                            >
                              <Icon size={18} />
                              <span className="min-w-0 flex-1 truncate text-left">{label}</span>
                              {count > 0 && (
                                <span className="text-[13px] tabular-nums text-zinc-400">{count}</span>
                              )}
                            </button>
                            {canCreateModule(id) && (
                              <button
                                type="button"
                                className="action text-emerald-300"
                                onClick={() => open(id, true)}
                              >
                                <Plus size={17} />
                                新建
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    <div className="space-y-1.5 border-t border-ink/8 pt-2">
                      {activeAdvancedGroups.map((group) => {
                        const isOpen = openGroup === group.id;
                        const total = groupCounts.get(group.id) ?? 0;
                        return (
                          <div
                            key={group.id}
                            className="overflow-hidden rounded-xl border border-ink/8 bg-zinc-950/35"
                          >
                            <button
                              type="button"
                              aria-expanded={isOpen}
                              className="action w-full justify-start gap-2 rounded-none px-3"
                              onClick={() => setOpenGroup(isOpen ? null : group.id)}
                            >
                              {isOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                              <span className="flex-1 text-left font-medium">{group.label}</span>
                              {total > 0 ? (
                                <span className="chip text-emerald-300 tabular-nums">{total}</span>
                              ) : (
                                <span className="text-[13px] text-zinc-400">
                                  {group.entries.length} 项
                                </span>
                              )}
                            </button>
                            {isOpen && (
                              <div className="space-y-1 border-t border-ink/7 p-2">
                                {group.entries.map(({ id, icon: Icon, label }) => {
                                  const count = counts.get(id) ?? 0;
                                  return (
                                    <div key={id} className="flex gap-1.5">
                                      <button
                                        type="button"
                                        className="action flex-1 justify-start text-sm"
                                        aria-pressed={active?.id === id}
                                        onClick={() => open(id)}
                                      >
                                        <Icon size={17} />
                                        <span className="min-w-0 flex-1 truncate text-left">
                                          {label}
                                        </span>
                                        {count > 0 && (
                                          <span className="text-[13px] tabular-nums text-zinc-400">
                                            {count}
                                          </span>
                                        )}
                                      </button>
                                      {canCreateModule(id) && (
                                        <button
                                          type="button"
                                          className="action px-3 text-emerald-300"
                                          aria-label={`新建${label}`}
                                          onClick={() => open(id, true)}
                                        >
                                          <Plus size={16} />
                                        </button>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </>
            )}

            {menu === "tools" && (
              <>
                {sharedConfigGroup && (
                  <div className="space-y-1.5">
                    <h3 className="px-1 text-[13px] font-medium text-zinc-400">双包通用配置</h3>
                    {sharedConfigGroup.entries.map(({ id, icon: Icon, label }) => {
                      const count = counts.get(id) ?? 0;
                      return (
                        <button
                          key={id}
                          type="button"
                          className="action w-full justify-start"
                          aria-pressed={active?.id === id}
                          onClick={() => open(id)}
                        >
                          <Icon size={18} />
                          <span className="flex-1 text-left">{label}</span>
                          {count > 0 && (
                            <span className="text-[13px] tabular-nums text-zinc-400">{count}</span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
                <div className="space-y-1.5 border-t border-ink/8 pt-2">
                  <h3 className="px-1 text-[13px] font-medium text-zinc-400">开发工具</h3>
                  <button type="button" className="action w-full justify-start"
                    onClick={() => { closeMenu(); onSearch(); }}>
                    <Search size={18} /> 项目搜索
                  </button>
                  {toolsGroup.entries.map(({ id, icon: Icon, label }) => (
                    <button
                      key={id}
                      type="button"
                      className="action w-full justify-start"
                      aria-pressed={active?.id === id}
                      onClick={() => open(id)}
                    >
                      <Icon size={18} />
                      {label}
                    </button>
                  ))}
                </div>
                <div className="flex flex-col gap-2 border-t border-ink/8 pt-2 [&>button]:justify-start">
                  {appearance}
                  {transfers(closeMenu)}
                </div>
              </>
            )}
          </div>
        </Panel>
      )}
    </>
  );
}
