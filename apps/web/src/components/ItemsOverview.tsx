import { type ItemMenuCategory, VirtualFileSystem, listRegisteredItems } from "@mc-studio/bedrock";
import { AlertTriangle, Ellipsis, PackageOpen } from "lucide-react";
import { useMemo, useState } from "react";
import { useProjectStore } from "../store/projectStore.js";
import type { Navigate } from "../workspace.js";
import { LibraryHeader, ResourceCard } from "./ResourceLibrary.js";
import { ItemArt } from "./ItemArt.js";
import { ItemWorkshop } from "./ItemWorkshop.js";
import { Panel } from "./Panel.js";
import { VanillaButton } from "./VanillaPicker.js";

interface ItemsOverviewProps {
  onOpenItem: (path: string, mode: "gui" | "code") => void;
  navigate: Navigate;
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

export function ItemsOverview({ onOpenItem, navigate }: ItemsOverviewProps) {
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
    <div className="page @container space-y-5">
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
      <LibraryHeader
        kind="items"
        count={items.length}
        query={search}
        setQuery={setSearch}
        navigate={navigate}
        filter={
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
        }
      >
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
      </LibraryHeader>
      {filteredItems.length === 0 ? (
        <div className="surface flex flex-col items-center gap-2 border-dashed bg-transparent py-12 text-center text-sm text-zinc-400 shadow-none sm:py-14">
          <PackageOpen size={28} aria-hidden="true" />
          {items.length === 0
            ? "还没有物品，点击「新建物品」选择模板。"
            : "没有匹配的物品，试试其他分类或关键词。"}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 @[19rem]:grid-cols-2 @xl:grid-cols-3 @xl:gap-4 @4xl:grid-cols-4">
          {filteredItems.map((item) => {
            const name = item.displayNameZh || item.displayNameEn || item.identifier;
            return (
              <ResourceCard
                key={item.path}
                kind="items"
                title={name}
                path={item.path}
                valid={!item.parseError}
                navigate={navigate}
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
                    <span
                      title={item.parseError}
                      className="mt-1 flex items-center gap-1 text-xs text-red-300"
                    >
                      <AlertTriangle size={14} aria-hidden="true" />
                      修复 JSON
                    </span>
                  )}
                </span>
              </ResourceCard>
            );
          })}
        </div>
      )}
    </div>
  );
}
