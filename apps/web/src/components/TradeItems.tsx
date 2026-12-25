import { Box, Plus, X } from "lucide-react";
import { createContext, useContext, useMemo, type ReactNode } from "react";
import { useProjectStore } from "../store/projectStore.js";
import { textureFor, useVanilla } from "../vanilla.js";
import { JsonField } from "./ComponentOptions.js";
import { Field, NumberField } from "./DefinitionForm.js";
import { Rules } from "./LootRules.js";
import { TradeFilters } from "./TradeFilters.js";
import { isRow, rows, str, type Row } from "./blockLoot.js";

const Catalog = createContext(new Map<string, { name: string; texture?: string }>());

export function TradeCatalog({ children }: { children: ReactNode }) {
  const references = useProjectStore((s) => s.references);
  const { assets } = useVanilla();
  const items = useMemo(() => {
    const list = new Map<string, { name: string; texture?: string }>();
    for (const node of references.nodes.values()) {
      if (node.path && (node.kind === "item" || node.kind === "block"))
        list.set(node.id, { name: node.label || node.id });
    }
    for (const [id, [name, texture]] of Object.entries(assets?.names ?? {})) {
      const key = "minecraft:" + id;
      if (!list.has(key)) list.set(key, { name, texture });
    }
    return list;
  }, [references, assets]);
  const options = useMemo(() =>
    Array.from(items, ([id, { name }]) => <option key={id} value={id}>{name}</option>),
  [items]);
  return (
    <Catalog.Provider value={items}>
      <datalist id="trade-items">{options}</datalist>
      {children}
    </Catalog.Provider>
  );
}

export function TradePreview({ slots }: { slots: Row[] }) {
  const items = useContext(Catalog);
  const { assets } = useVanilla();
  const snapshot = useProjectStore((s) => s.snapshot);
  return (
    <span className="flex min-w-0 flex-wrap items-center gap-2">
      {!slots.length && <span className="text-amber-300">缺少物品</span>}
      {slots.map((slot, index) => {
        const choices = rows(slot.choice) ? slot.choice : [slot];
        const first = choices[0];
        const id = str(first?.item);
        const entry = items.get(id) ?? items.get(id.replace(/:\d+$/, ""));
        const image = assets && entry?.texture && textureFor(assets, snapshot, entry.texture);
        const quantity = first?.quantity ?? 1;
        const count = isRow(quantity) ? `${quantity.min ?? 1}–${quantity.max ?? 1}` : String(quantity);
        return (
          <span key={index} className="flex min-w-0 items-center gap-1.5" title={id}>
            {index > 0 && <Plus size={12} />}
            {image ? (
              <img className="size-7 shrink-0 object-contain [image-rendering:pixelated]"
                src={"data:image/png;base64," + image} alt="" />
            ) : <Box size={18} className="shrink-0 text-zinc-400" />}
            <span className="truncate">{entry?.name || id || "未设置"}</span>
            <span className="shrink-0 text-xs text-zinc-400">× {count}</span>
            {choices.length > 1 && <span className="chip">{choices.length} 选 1</span>}
          </span>
        );
      })}
    </span>
  );
}

function Quantity({ value, change }: { value: unknown; change: (next: unknown) => void }) {
  const range = isRow(value);
  const min = Number(range ? value.min ?? 1 : value ?? 1);
  const max = range ? Number(value.max ?? 1) : min;
  if (!Number.isFinite(min) || !Number.isFinite(max))
    return <JsonField label="数量" value={value} change={change} />;
  return (
    <div className="grid grid-cols-2 items-end gap-2 @xs:grid-cols-3">
      <Field label="数量">
        <select className="control" value={range ? "range" : "fixed"}
          onChange={(e) => change(e.target.value === "range" ? { min, max } : min)}>
          <option value="fixed">固定</option>
          <option value="range">随机</option>
        </select>
      </Field>
      <NumberField label={range ? "最小值" : "件数"} min={1} value={min}
        onChange={(n) => change(range ? { ...value, min: n, max: Math.max(n, max) } : n)} />
      {range && <NumberField label="最大值" min={min} value={max}
        onChange={(n) => change({ ...value, max: n })} />}
    </div>
  );
}

function ItemFields({ item, change }: { item: Row; change: (next: Row) => void }) {
  return (
    <div className="@container min-w-0 space-y-3">
      <Field label="物品 ID">
        <input className="control w-full" list="trade-items" spellCheck={false} autoCapitalize="off"
          placeholder="minecraft:emerald" value={str(item.item)}
          onChange={(e) => change({ ...item, item: e.target.value })} />
      </Field>
      {!str(item.item).trim() && <p className="text-xs text-amber-300">请选择或填写物品 ID。</p>}
      <Quantity value={item.quantity} change={(quantity) => change({ ...item, quantity })} />
      <NumberField label="价格波动系数" value={Number(item.price_multiplier ?? 0.05)} step="any"
        onChange={(price_multiplier) => change({ ...item, price_multiplier })} />
      <details className="space-y-2">
        <summary className="cursor-pointer text-xs text-zinc-400">
          函数与过滤条件{(rows(item.functions) && item.functions.length) || item.filters ? " · 已设置" : ""}
        </summary>
        <Rules field="functions" row={item} change={change} trade />
        <TradeFilters value={item.filters} change={(filters) => change({ ...item, filters })} />
        <details>
          <summary className="cursor-pointer text-xs text-zinc-400">高级 · 全部物品函数 JSON</summary>
          <JsonField label="物品函数" value={item.functions ?? []}
            change={(functions) => change({ ...item, functions })} />
        </details>
        <a className="text-xs text-emerald-300 hover:underline" target="_blank" rel="noreferrer"
          href="https://learn.microsoft.com/en-us/minecraft/creator/documents/lootandtradetablefunctions?view=minecraft-bedrock-stable">
          微软函数文档 ↗
        </a>
      </details>
    </div>
  );
}

export function TradeItems({ side, slots, change }: {
  side: "wants" | "gives";
  slots: Row[];
  change: (slots: Row[]) => void;
}) {
  const payment = side === "wants";
  const label = payment ? "玩家支付" : "玩家获得";
  const initial = { item: payment ? "minecraft:emerald" : "minecraft:bread", quantity: 1 };
  return (
    <div className="min-w-0 space-y-3">
      <div className="flex min-h-9 items-center justify-between gap-2">
        <h4 className="text-sm font-medium">{label} <span className="text-xs text-zinc-400">{side}</span></h4>
        {slots.length < (payment ? 2 : 1) && (
          <button type="button" className="action px-1 text-xs text-emerald-300"
            onClick={() => change([...slots, initial])}>
            <Plus size={14} />添加物品
          </button>
        )}
      </div>
      {slots.map((slot, index) => {
        const choices = rows(slot.choice) ? slot.choice : [slot];
        const set = (next: Row) => change(slots.map((old, i) => i === index ? next : old));
        const setChoices = (choice: Row[]) => set(slot.choice ? { ...slot, choice } : { choice });
        return (
          <div key={index} className="space-y-3 rounded-lg border border-ink/10 bg-ink/[0.025] p-3">
            {choices.map((item, i) => (
              <div key={i} className="space-y-2 border-ink/10 not-first:border-t not-first:pt-2">
                {choices.length > 1 && (
                  <div className="flex items-center justify-between text-xs text-zinc-400">
                    候选物品 {i + 1}
                    <button type="button" className="action danger min-h-6 px-1" aria-label="移除候选物品"
                      onClick={() => setChoices(choices.filter((_, j) => j !== i))}><X size={14} /></button>
                  </div>
                )}
                <ItemFields item={item} change={(next) => {
                  if (!slot.choice) set(next);
                  else setChoices(choices.map((old, j) => i === j ? next : old));
                }} />
              </div>
            ))}
            <div className="flex flex-wrap items-center justify-between gap-1">
              <button type="button" className="action min-h-7 px-1 text-xs text-emerald-300"
                onClick={() => setChoices([...choices, initial])}>
                <Plus size={13} />添加候选物品
              </button>
              {slots.length > 1 && (
                <button type="button" className="action danger min-h-7 px-1 text-xs"
                  onClick={() => change(slots.filter((_, i) => i !== index))}>移除物品</button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
