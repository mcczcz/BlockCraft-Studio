import { Clock3, Search, Star } from "lucide-react";
import { useState } from "react";
import { useProjectStore } from "../store/projectStore.js";
import type { WorkspacePreferences } from "../store/workspacePreferences.js";
import { moduleGroups, modules, type Navigate, type WorkspaceModule } from "../workspace.js";
import { Panel } from "./Panel.js";
import { baseName } from "./fileOperations.js";

function matchesModule(m: { label: string; id: string }, group: string, query: string) {
  return (m.label + " " + m.id + " " + group).toLowerCase().includes(query.trim().toLowerCase());
}

export function RecentEdits({
  recent,
  open,
  navigate,
  search,
}: {
  recent: string[];
  open: (path: string) => void;
  navigate: Navigate;
  search: () => void;
}) {
  const files = useProjectStore((s) => s.snapshot.files);
  const references = useProjectStore((s) => s.references);
  const paths = recent.filter((path) => files[path]);
  return (
    <section className="surface @container flex flex-col gap-3 p-3 @sm:p-4">
      <div className="flex items-center gap-2">
        <Clock3 size={16} className="text-emerald-300" />
        <h2 className="text-sm font-semibold">最近修改</h2>
        <button
          type="button"
          className="action ml-auto min-h-8 px-2 text-[13px]"
          onClick={search}
        >
          <Search size={14} /> 项目搜索
        </button>
      </div>
      {!paths.length && (
        <p className="flex min-h-24 flex-1 flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-ink/12 bg-zinc-950/30 text-[13px] text-zinc-400">
          修改过的资源会显示在这里
          <button
            type="button"
            className="text-emerald-300 hover:underline"
            onClick={() => navigate("items", "create")}
          >
            从物品模板开始
          </button>
        </p>
      )}
      {paths.length > 0 && (
        <div className="grid grid-cols-1 gap-2 @[26rem]:grid-cols-2">
          {paths.map((path) => {
            const entry = modules.find((m) => m.id !== "references" && m.matches(path))!;
            const file = files[path];
            const Icon = entry.icon;
            const resource = references.byPath.get(path)?.[0];
            const label = resource?.kind === "item" && resource.label;
            return (
              <button
                key={path}
                type="button"
                title={path}
                onClick={() => open(path)}
                className="surface-interactive flex min-w-0 items-center gap-2 rounded-lg border border-ink/8 bg-zinc-950/40 p-2 text-left"
              >
                {file?.kind === "binary" && /\.png$/i.test(path) ? (
                  <img
                    alt=""
                    src={"data:image/png;base64," + file.base64}
                    className="size-8 shrink-0 object-contain [image-rendering:pixelated]"
                  />
                ) : (
                  <Icon size={17} className="mx-1.5 shrink-0 text-emerald-300" />
                )}
                <span className="min-w-0">
                  <strong className="block truncate text-sm font-medium text-zinc-100">
                    {label || baseName(path)}
                  </strong>
                  <span className="block truncate font-mono text-xs text-zinc-400">{path}</span>
                </span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}

export function WorkspaceShortcuts({
  preferences: { favorites, toggleFavorite },
  accentFor,
  navigate,
}: {
  preferences: WorkspacePreferences;
  accentFor: (entry: WorkspaceModule) => string;
  navigate: Navigate;
}) {
  const [manage, setManage] = useState(false);
  const [query, setQuery] = useState("");
  const saved = favorites.flatMap((id) => modules.filter((m) => m.id === id));
  const common = modules.filter(
    (m) => ["items", "blocks", "recipes", "textures"].includes(m.id) && !favorites.includes(m.id),
  );
  return (
    <section className="surface @container flex flex-col gap-3 p-3 @sm:p-4">
      <div className="flex items-center gap-2">
        <Star size={16} className="text-amber-300" />
        <h2 className="text-sm font-semibold">常用与收藏</h2>
        <button
          type="button"
          className="action ml-auto min-h-8 px-2 text-[13px] text-emerald-300"
          onClick={() => {
            setQuery("");
            setManage(true);
          }}
        >
          {saved.length ? "管理收藏" : "添加收藏"}
        </button>
      </div>
      <div className="grid grid-cols-2 gap-2 @md:grid-cols-3 @2xl:grid-cols-4">
        {[...saved, ...common].map((entry) => {
          const { id, label, icon: Icon } = entry;
          return (
            <button
              key={id}
              type="button"
              title={label}
              className="surface-interactive flex min-w-0 items-center gap-2 rounded-lg border border-ink/8 bg-zinc-950/40 p-2 text-left"
              onClick={() => navigate(id)}
            >
              <span className={`grid size-8 shrink-0 place-items-center rounded-md ${accentFor(entry)}`}>
                <Icon size={17} />
              </span>
              <span className="min-w-0 flex-1 truncate font-medium">{label}</span>
              {favorites.includes(id) && (
                <Star size={13} className="shrink-0 fill-current text-amber-300" />
              )}
            </button>
          );
        })}
      </div>
      {manage && (
        <Panel title="管理收藏模块" layout="picker" onClose={() => setManage(false)}>
          <input
            className="control m-3 shrink-0"
            type="search"
            aria-label="筛选收藏模块"
            placeholder="输入模块名称…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 pb-4">
            {!moduleGroups.some((g) => g.entries.some((m) => matchesModule(m, g.label, query))) && (
              <p className="p-3 text-sm text-zinc-400">没有匹配的模块</p>
            )}
            {moduleGroups.map((group) => {
              const entries = group.entries.filter((m) => matchesModule(m, group.label, query));
              if (!entries.length) return null;
              return (
                <div key={group.id}>
                  <h3 className="mb-1 text-[13px] text-zinc-400">{group.label}</h3>
                  <div className="grid grid-cols-2 gap-1 sm:grid-cols-3">
                    {entries.map(({ id, label }) => {
                      const active = favorites.includes(id);
                      return (
                        <button
                          type="button"
                          key={id}
                          aria-pressed={active}
                          onClick={() => toggleFavorite(id)}
                          className="action min-w-0 justify-start px-2 text-[13px]"
                        >
                          <Star
                            size={14}
                            className={active ? "shrink-0 fill-current text-amber-300" : "shrink-0"}
                          />
                          <span className="truncate">{label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="flex items-center justify-between border-t border-ink/8 p-3">
            <span className="text-[13px] text-zinc-400">
              已收藏 {saved.length} 个 · 仅保存在此浏览器
            </span>
            <button type="button" className="action primary" onClick={() => setManage(false)}>
              完成
            </button>
          </div>
        </Panel>
      )}
    </section>
  );
}
