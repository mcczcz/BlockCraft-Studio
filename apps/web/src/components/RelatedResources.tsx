import { ArrowUpRight, Network, Search } from "lucide-react";
import { useState } from "react";
import { modules, type Navigate } from "../workspace.js";
import { AnalysisNotice } from "./AnalysisNotice.js";
import { Panel } from "./Panel.js";
import type { ResourceDirectory } from "./resourceDirectory.js";

export function RelatedResources({
  path,
  directory,
  open,
  navigate,
  close,
}: {
  path: string;
  directory: ResourceDirectory;
  open: (path: string) => void;
  navigate: Navigate;
  close: () => void;
}) {
  const [query, setQuery] = useState("");
  const current = directory.get(path);
  const filter = query.trim().toLowerCase();
  const groups = [
    { title: "使用的资源", links: current?.uses },
    { title: "引用此文件", links: current?.users },
  ].map(({ title, links }) => ({
    title,
    rows: Array.from(links ?? []).filter(([target, role]) => {
      const file = directory.get(target)!;
      return (
        !filter ||
        [role, target, file.title, ...file.aliases].some((v) => v.toLowerCase().includes(filter))
      );
    }),
  }));
  return (
    <Panel title="关联资源" layout="picker" onClose={close}>
      <div className="space-y-3 border-b border-ink/8 p-4">
        <div className="flex items-center gap-2">
          <span className="min-w-0 flex-1 truncate text-sm font-semibold">{current?.title}</span>
          <button
            type="button"
            className="action ghost-outline min-h-8 px-2 text-xs"
            onClick={() => {
              close();
              navigate("references", "edit");
            }}
          >
            <Network size={14} /> 引用关系
          </button>
        </div>
        <code className="block break-all text-xs text-zinc-400">{path}</code>
        <div className="relative">
          <Search size={15} className="absolute top-1/2 left-3 -translate-y-1/2 text-zinc-400" />
          <input
            className="control w-full pl-9"
            type="search"
            aria-label="筛选关联资源"
            placeholder="筛选名称、用途、ID 或路径…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>
      <AnalysisNotice />
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3">
        {groups.map(
          ({ title, rows }) =>
            rows.length > 0 && (
              <section key={title}>
                <h3 className="mb-1 px-2 text-xs font-medium text-zinc-400">
                  {title} · {rows.length}
                </h3>
                {rows.map(([target, role]) => {
                  const file = directory.get(target)!;
                  const entry = modules.find((m) => m.id !== "references" && m.matches(target))!;
                  const Icon = entry.icon;
                  return (
                    <button
                      type="button"
                      key={target}
                      title={"打开 " + target}
                      onClick={() => {
                        close();
                        open(target);
                      }}
                      className="flex w-full items-center gap-3 rounded-lg p-2 text-left hover:bg-ink/7"
                    >
                      <Icon size={17} className="shrink-0 text-emerald-300" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{file.title}</span>
                        <code className="block truncate text-xs text-zinc-400">{target}</code>
                      </span>
                      <span className="chip max-w-[35%] truncate">
                        {role === "其他字段" ? entry.label : role}
                      </span>
                      <ArrowUpRight size={14} className="shrink-0 text-zinc-400" />
                    </button>
                  );
                })}
              </section>
            ),
        )}
        {!groups.some((g) => g.rows.length) && (
          <p className="py-6 text-center text-sm text-zinc-400">
            {filter ? "没有匹配的关联资源" : "暂未找到可打开的项目内关联资源"}
          </p>
        )}
      </div>
    </Panel>
  );
}
