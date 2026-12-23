import { type ItemMenuCategory, VirtualFileSystem, listRegisteredItems } from "@mc-studio/bedrock";
import { AlertTriangle, Ellipsis, PackageOpen, Plus, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { useProjectStore } from "../store/projectStore.js";
import { ItemArt } from "./ItemArt.js";
import { ItemWorkshop } from "./ItemWorkshop.js";
import { Panel } from "./Panel.js";
import { VanillaButton } from "./VanillaPicker.js";

interface ItemsOverviewProps {
  onOpenItem: (path: string, mode: "gui" | "code") => void;
  onCreateNew: () => void;
}

const CATEGORY_LABELS: Record<ItemMenuCategory, string> = {
  equipment: "装备",
  items: "物品",
  nature: "自然",
  construction: "建筑",
  none: "隐藏",
};

const filters = [
  { id: "all", label: "全部" },
  ...Object.entries(CATEGORY_LABELS).map(([id, label]) => ({ id, label })),
];

export function ItemsOverview({ onOpenItem, onCreateNew }: ItemsOverviewProps) {
  const snapshot = useProjectStore((state) => state.snapshot);
  const [search, setSearch] = useState("");
  const [tool, setTool] = useState<"more" | "batch" | "gear" | "templates" | null>(null);
  const [categoryFilter, setCategoryFilter] = useState("all");

  const items = useMemo(() => {
    const vfs = VirtualFileSystem.fromSnapshot(snapshot);
    return listRegisteredItems(vfs);
  }, [snapshot]);

  const filteredItems = items.filter((item) => {
    if (categoryFilter !== "all" && item.menuCategory !== categoryFilter) {
      return false;
    }
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      item.identifier.toLowerCase().includes(q) ||
      item.displayNameZh.toLowerCase().includes(q) ||
      item.displayNameEn.toLowerCase().includes(q) ||
      item.path.toLowerCase().includes(q)
    );
  });

  return (
    <div className="page @container">
      {tool === "more" && (
        <Panel title="更多操作" layout="confirm" onClose={() => setTool(null)}>
          <div className="grid gap-2 p-4">
            <button
              type="button"
              className="action ghost-outline justify-start"
              onClick={() => setTool("templates")}
            >
              个人模板
            </button>
            <button
              type="button"
              className="action ghost-outline justify-start"
              onClick={() => setTool("gear")}
            >
              套装生成
            </button>
            <button
              type="button"
              className="action ghost-outline justify-start"
              disabled={!items.length}
              onClick={() => setTool("batch")}
            >
              批量修改
            </button>
          </div>
        </Panel>
      )}
      {tool && tool !== "more" && (
        <ItemWorkshop
          mode={tool}
          items={items}
          onClose={() => setTool(null)}
          onOpen={(p) => onOpenItem(p, "gui")}
        />
      )}
      <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2 sm:mb-5">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">物品库</h1>
          <span className="text-sm text-zinc-400">{items.length} 件物品</span>
        </div>
        <button className="action primary ml-auto" type="button" onClick={onCreateNew}>
          <Plus size={17} aria-hidden="true" />
          新建物品
        </button>
        <div className="flex w-full flex-wrap gap-2 @xl:w-auto">
          <VanillaButton kind="items" onOpen={onOpenItem} />
          <button
            type="button"
            className="action ghost-outline"
            aria-haspopup="dialog"
            onClick={() => setTool("more")}
          >
            <Ellipsis size={16} aria-hidden="true" />
            更多操作
          </button>
        </div>
      </div>
      {items.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <div className="relative min-w-0 flex-[1_1_10rem] @xl:max-w-80">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-zinc-400"
              size={16}
            />
            <input
              type="search"
              aria-label="搜索物品"
              placeholder="搜索名称或 ID"
              className="control w-full pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select
            aria-label="物品分类"
            className="control shrink-0"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
          >
            {filters.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
      )}
      {filteredItems.length === 0 ? (
        <div className="surface flex flex-col items-center gap-2 border-dashed bg-transparent py-12 text-center text-sm text-zinc-400 shadow-none sm:py-14">
          <PackageOpen size={28} aria-hidden="true" />
          {items.length === 0
            ? "还没有物品，点击「新建物品」选择模板。"
            : "没有匹配的物品，试试其他分类或关键词。"}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 @xl:grid-cols-3 @xl:gap-4 @4xl:grid-cols-4">
          {filteredItems.map((item) => {
            const name = item.displayNameZh || item.displayNameEn || item.identifier;
            return (
              <button
                key={item.path}
                type="button"
                onClick={() => onOpenItem(item.path, item.parseError ? "code" : "gui")}
                title={item.parseError || name}
                className="surface flex flex-col overflow-hidden p-0 text-left shadow-none transition-colors hover:border-ink/20 hover:bg-ink/[0.04] sm:p-0"
              >
                <ItemArt item={item} />
                <span className="block w-full p-3">
                  <span className="flex items-center gap-2">
                    <strong className="truncate text-sm font-semibold text-zinc-100 sm:text-base">
                      {name}
                    </strong>
                    <span className="ml-auto hidden shrink-0 text-xs text-zinc-400 @xl:inline">
                      {CATEGORY_LABELS[item.menuCategory]}
                    </span>
                  </span>
                  {item.identifier && item.identifier !== name && (
                    <code className="mt-1 block truncate text-xs text-zinc-400">
                      {item.identifier}
                    </code>
                  )}
                  {item.parseError && (
                    <span className="mt-1 flex items-center gap-1 text-xs text-red-300">
                      <AlertTriangle size={14} aria-hidden="true" />
                      修复 JSON
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
