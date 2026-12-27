import { Search } from "lucide-react";
import { type ReactNode, useState } from "react";
import { ItemChip, ItemIcon, useItemCatalog } from "./ItemChip.js";
import { Panel } from "./Panel.js";

const tabs = ["全部", "项目", "原版", "最近使用"] as const;
let recent: string[] = [];

function Picker({ value, select, close }: { value: string; select: (id: string) => void; close: () => void }) {
  const catalog = useItemCatalog();
  const [tab, setTab] = useState<(typeof tabs)[number]>("全部");
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(72);
  const term = query.trim().toLowerCase();
  const ids = (tab === "最近使用" ? recent : Array.from(catalog.keys())).filter((id) => {
    const entry = catalog.get(id);
    if (!entry || (tab === "项目" && entry.vanilla) || (tab === "原版" && !entry.vanilla)) return false;
    return !term || `${entry.name} ${id}`.toLowerCase().includes(term);
  });
  const customId = query.trim();
  const manual = /^[a-z0-9_.-]+:[a-z0-9_./-]+$/.test(customId) && !catalog.has(customId);
  function pick(id: string) {
    recent = [id, ...recent.filter((old) => old !== id)].slice(0, 24);
    select(id);
    close();
  }
  return (
    <Panel layout="picker" title="选择物品或方块" onClose={close}>
      <div className="shrink-0 space-y-2 border-b border-ink/8 p-3">
        <div className="relative">
          <Search size={16} className="absolute top-1/2 left-3 -translate-y-1/2 text-zinc-400" />
          <input type="search" autoFocus aria-label="搜索物品名称或 ID" className="control w-full pl-9"
            placeholder="输入中文名或 ID，例如：钻石" value={query}
            onChange={(e) => { setQuery(e.target.value); setLimit(72); }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing && ids.length === 1) pick(ids[0]!);
            }} />
        </div>
        <div className="flex flex-wrap gap-1">
          {tabs.map((name) => <button key={name} className="action px-2 text-[13px]" type="button"
            aria-pressed={tab === name} onClick={() => { setTab(name); setLimit(72); }}>{name}</button>)}
        </div>
      </div>
      <div key={tab + term} className="min-h-0 flex-1 overflow-y-auto p-3">
        <div className="grid grid-cols-[repeat(auto-fill,minmax(6.25rem,1fr))] gap-1.5">
          {ids.slice(0, limit).map((id) => {
            const entry = catalog.get(id)!;
            return (
              <button type="button" key={id} title={`${entry.name} · ${id}`} onClick={() => pick(id)}
                aria-pressed={value === id} aria-label={`${entry.name} ${id}`}
                className="flex min-w-0 flex-col items-center gap-1 rounded-lg border border-ink/10 bg-ink/[.02] p-2 hover:bg-ink/7 aria-pressed:border-emerald-400 aria-pressed:bg-emerald-400/10">
                <ItemIcon id={id} size={34} />
                <span className="w-full truncate text-[13px]">{entry.name}</span>
                <span className="w-full truncate text-[11px] text-zinc-400">{entry.vanilla ? id.slice(10) : id}</span>
              </button>
            );
          })}
        </div>
        {manual && <button type="button" className="action ghost-outline w-full text-emerald-300"
          onClick={() => pick(customId)}><span className="truncate">使用自定义 ID：{customId}</span></button>}
        {!manual && !ids.length && <p className="py-8 text-center text-sm text-zinc-400">
          {tab === "最近使用" && !term ? "选过的物品会出现在这里。" : "没有匹配的物品，试试其他名称或切换到「全部」。"}
        </p>}
        {ids.length > limit && <button className="action mt-3 w-full" type="button"
          onClick={() => setLimit(limit + 72)}>显示更多（还有 {ids.length - limit} 项）</button>}
      </div>
    </Panel>
  );
}

type PickProps = { value?: string; change: (id: string) => void; label: string };

export function ItemPickButton({ value = "", change, label, children, className }: PickProps & {
  children: ReactNode; className: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={className} aria-label={label} title={label} aria-haspopup="dialog"
        onClick={() => setOpen(true)}>{children}</button>
      {open && <Picker value={value} select={change} close={() => setOpen(false)} />}
    </>
  );
}

export function ItemSelector({ value = "", change, label, list }: PickProps & { list: string }) {
  return (
    <div className="min-w-0 flex-1 space-y-1" data-field={label} data-keywords={value}>
      <div className="flex min-w-0 items-center gap-2">
        <span className="truncate text-[13px] text-zinc-300">{label}</span>
        <ItemPickButton value={value} change={change} label={`选择${label}`}
          className="action ghost-outline ml-auto min-w-0 max-w-[72%] shrink px-2 text-xs text-emerald-300">
          {value && <ItemChip id={value.replace(/:\d+$/, "")} size={20} />}
          <span>{value ? "更换" : "选择物品"}</span>
        </ItemPickButton>
      </div>
      <input className="control w-full font-mono text-[13px]" aria-label={`${label} ID`} list={list}
        autoCapitalize="off" spellCheck={false} value={value} placeholder="也可以直接输入 ID"
        onChange={(e) => change(e.target.value)} />
    </div>
  );
}
