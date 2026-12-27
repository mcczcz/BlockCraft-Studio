import { ArrowUpRight, ChevronDown, Gift, Layers3, Plus, Table2, Trash2 } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { useProjectStore } from "../store/projectStore.js";
import { useVanilla } from "../vanilla.js";
import type { Navigate } from "../workspace.js";
import { Field, NumberField } from "./DefinitionForm.js";
import { ItemPickButton, ItemSelector } from "./ItemSelector.js";
import { ItemChip, ItemIcon, useItemCatalog } from "./ItemChip.js";
import { RangeField, Rules } from "./LootRules.js";
import { type Row, isRow, linkedBlocks, newPool, rows, str, tablePaths } from "./blockLoot.js";
import { type EntryOdds, entryOdds, percent, poolOdds } from "./lootModel.js";

function replace(list: Row[], index: number, next: Row | undefined) {
  if (!next) return list.filter((_, i) => i !== index);
  if (index < 0) return [...list, next];
  return list.map((row, i) => (i === index ? next : row));
}

const types: Record<string, string> = { item: "物品", loot_table: "引用战利品表", empty: "空掉落" };

function EntryTarget({ type, name, size = 24 }: { type: string; name: string; size?: number }) {
  if (type === "loot_table")
    return (
      <span className="flex min-w-0 items-center gap-2" title={name}>
        <Table2 size={Math.round(size * 0.75)} className="shrink-0 text-zinc-400" />
        <span className="min-w-0 truncate">{name || "未指定战利品表"}</span>
      </span>
    );
  if (type === "empty") return <span className="text-zinc-400">空掉落</span>;
  if (!name) return <span className="text-amber-300">未指定物品</span>;
  return <ItemChip id={name} size={size} />;
}

function countText(odds: EntryOdds) {
  if (odds.type === "empty") return "";
  if (odds.type === "loot_table") return "";
  return odds.min === odds.max ? `× ${odds.min}` : `× ${odds.min}–${odds.max}`;
}

// 每次触发这张表实际会得到什么。权重、概率类条件和抽取次数在这里合成为真实掉落率。
function DropPreview({ pools }: { pools: Row[] }) {
  const catalog = useItemCatalog();
  const odds = useMemo(() => pools.map(poolOdds), [pools]);
  const drops = odds.flatMap((pool, p) =>
    pool.entries
      .map((entry, index) => ({ pool, index, entry, poolIndex: p }))
      .filter((row) => row.entry.type !== "empty"),
  );
  const miss = odds.reduce((product, pool) => product * Math.pow(pool.miss, pool.rolls), 1);
  const expected = odds.reduce((sum, pool) => sum + pool.expected, 0);
  const uncertain = odds.some((pool) => pool.uncertain);
  if (!pools.length) return null;
  return (
    <section className="surface space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-semibold">掉落预览</h2>
        <span className="text-xs text-zinc-400">
          {uncertain ? "部分条件无法换算，实际概率可能更低" : "已按权重、概率条件与抽取次数换算"}
        </span>
      </div>
      {!drops.length ? (
        <p className="text-sm text-amber-300">这张表不会掉落任何物品。</p>
      ) : (
        <div className="space-y-2">
          {drops.map(({ pool, index, entry, poolIndex }) => {
            const hit = pool.rolls > 0 ? 1 - Math.pow(1 - entry.chance, pool.rolls) : 0;
            return (
              <div
                key={poolIndex + "-" + index}
                className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 text-sm"
              >
                <ItemIcon id={entry.name} size={28} />
                <span className="min-w-0">
                  <span className="flex min-w-0 items-baseline gap-2">
                    <span className="truncate">{catalog.get(entry.name)?.name || entry.name || "未指定物品"}</span>
                    <span className="shrink-0 text-xs text-zinc-400">{countText(entry)}</span>
                    {odds.length > 1 && (
                      <span className="shrink-0 text-xs text-zinc-500">奖池 {poolIndex + 1}</span>
                    )}
                  </span>
                  <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-ink/8">
                    <span
                      className="block h-full rounded-full bg-emerald-400"
                      style={{ width: Math.min(100, hit * 100) + "%" }}
                    />
                  </span>
                </span>
                <span className="w-14 shrink-0 text-right tabular-nums">{percent(hit)}%</span>
              </div>
            );
          })}
          {miss > 0.0005 && (
            <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 text-sm text-zinc-400">
              <span className="grid size-7 place-items-center rounded-md border border-dashed border-ink/15 text-xs">
                空
              </span>
              <span>什么都不掉</span>
              <span className="w-14 shrink-0 text-right tabular-nums">{percent(miss)}%</span>
            </div>
          )}
        </div>
      )}
      <p className="border-t border-ink/8 pt-2 text-xs text-zinc-400">
        每次触发平均掉落 <strong className="text-zinc-200">{expected.toFixed(2)}</strong> 个物品
        {uncertain && "（未计入无法换算的条件）"}
      </p>
    </section>
  );
}

// 快捷编辑只处理无条件的单个 set_count，叠加、条件或特殊格式仍由完整函数编辑器处理。
function EntryCount({ entry, change }: { entry: Row; change: (entry: Row) => void }) {
  if (entry.type !== "item") return <span className="text-zinc-500">—</span>;
  const rules = entry.functions ?? [];
  const advanced = <span className="text-xs text-zinc-400" title="在设置中的物品效果里修改数量">见设置</span>;
  if (!rows(rules)) return advanced;
  const counts = rules.filter((rule) => str(rule.function).replace(/^minecraft:/, "") === "set_count");
  const rule = counts[0];
  if (counts.length > 1 || rule?.add || rule?.conditions != null) return advanced;
  const value = rule ? rule.count : 1;
  const set = (count: number | Row) => {
    const functions = rule
      ? rules.map((old) => old === rule ? { ...rule, count } : old)
      : [...rules, { function: "set_count", count }];
    change({ ...entry, functions });
  };
  if (typeof value === "number") return <NumberField label="数量" value={value} onChange={set} />;
  if (!isRow(value) || typeof value.min !== "number" || typeof value.max !== "number") return advanced;
  const { min, max } = value;
  return (
    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-1">
      <NumberField label="最少数量" value={min} onChange={(n) => set({ ...value, min: n, max: Math.max(n, max) })} />
      <span className="text-zinc-500">–</span>
      <NumberField label="最多数量" value={max} min={min} onChange={(n) => set({ ...value, max: n })} />
    </div>
  );
}

function Entry({
  entry,
  total,
  change,
  remove,
  path,
  scope,
}: {
  entry: Row;
  total: number;
  change: (entry: Row) => void;
  remove: () => void;
  path: string;
  /** 折叠状态的持久化键需要跨奖池唯一，否则不同奖池的同序号条目会互相串状态 */
  scope: string;
}) {
  const type = str(entry.type);
  const weight = Number(entry.weight ?? 1);
  const odds = entryOdds(entry, total);
  function setType(next: string) {
    change({
      ...entry,
      type: next,
      name: next === "item" ? "minecraft:stone" : next === "loot_table" ? "" : undefined,
    });
  }
  const details = useRef<HTMLDetailsElement>(null);
  const [expanded, setExpanded] = useState(false);
  const catalog = useItemCatalog();
  const name = str(entry.name);
  const label = catalog.get(name)?.name || name || types[type] || "未指定物品";
  function toggle() {
    if (details.current) details.current.open = !details.current.open;
  }
  return (
    <tbody data-outline={label} data-keywords={name} data-detail={`${percent(odds.share)}%`}>
      <tr className="loot-row border-t border-ink/8 hover:bg-ink/[.025]">
        <td>
          <button type="button" className="block w-full min-w-0 text-left" onClick={toggle}
            aria-label={`编辑 ${label}`} aria-expanded={expanded}>
            <EntryTarget type={type} name={name} />
            <span className="mt-0.5 block truncate text-xs text-zinc-400" title={odds.summary}>{odds.summary}</span>
          </button>
        </td>
        <td className="quick-number"><EntryCount entry={entry} change={change} /></td>
        <td className="quick-number">
          <NumberField label="权重" min={1} value={weight} onChange={(n) => change({ ...entry, weight: n })} />
        </td>
        <td className="text-right text-[13px] text-emerald-300 tabular-nums" title="单次抽中概率，不含触发条件">
          {total > 0 && Number.isFinite(weight) ? `${percent(odds.share)}%` : "—"}
        </td>
        <td>
          <button type="button" data-expand aria-expanded={expanded} className="action w-full px-1 text-xs"
            aria-label={`${expanded ? "收起" : "展开"}${label}的设置`} onClick={toggle}>
            {expanded ? "收起" : "设置"}<ChevronDown size={14} className={expanded ? "rotate-180" : ""} />
          </button>
        </td>
      </tr>
      <tr className="loot-detail"><td colSpan={5}>
        <details ref={details} data-component={scope} onToggle={(e) => setExpanded(e.currentTarget.open)}>
          <summary className="hidden">{label}的设置</summary>
          <div className="space-y-3 border-l-2 border-emerald-400/40 bg-ink/[.02] p-3">
            <Field label="条目类型">
              <select className="control" value={type} onChange={(e) => setType(e.target.value)}>
                {!types[type] && <option value={type} disabled>{type || "未知类型"}</option>}
                {Object.entries(types).map(([key, title]) => <option key={key} value={key}>{title}</option>)}
              </select>
            </Field>
            {type === "item" && <ItemSelector label="物品或方块" list="drop-items" value={name}
              change={(id) => change({ ...entry, name: id })} />}
            {type === "loot_table" && (
              <Field label="战利品表路径" hint="填写项目内另一张战利品表的路径">
                <input className="control" spellCheck={false} autoCapitalize="off" list="drop-tables"
                  placeholder="loot_tables/blocks/ore.json" value={name}
                  onChange={(e) => change({ ...entry, name: e.target.value })} />
              </Field>
            )}
            {type === "loot_table" && entry.name === path.slice(3) && (
              <p role="alert" className="text-xs text-red-300">
                不能引用当前战利品表，请更换路径。
              </p>
            )}
            {!types[type] && (
              <p className="text-xs text-amber-300">此条目的详细配置请在 JSON 中编辑。</p>
            )}
            <Rules field="conditions" row={entry} change={change} scope={scope + "-conditions"} />
            {(type === "item" || entry.functions !== undefined) && (
              <Rules field="functions" row={entry} change={change} scope={scope + "-functions"} />
            )}
            <div className="flex justify-end border-t border-ink/8 pt-2">
              <button type="button" className="action danger text-xs" onClick={remove}>
                <Trash2 size={14} />
                删除条目
              </button>
            </div>
          </div>
        </details>
      </td></tr>
    </tbody>
  );
}

function DropOptions({ path }: { path: string }) {
  const references = useProjectStore((s) => s.references);
  const snapshot = useProjectStore((s) => s.snapshot);
  const { assets } = useVanilla();
  const vanilla = useMemo(
    () =>
      Object.entries(assets?.names ?? {}).map(([id, [name]]) => (
        <option key={id} value={"minecraft:" + id}>
          {name}
        </option>
      )),
    [assets],
  );
  const items = new Map<string, string>();
  for (const n of references.nodes.values())
    if (n.path && (n.kind === "item" || n.kind === "block"))
      items.set(n.id, n.label || (n.kind === "block" ? "项目方块" : "项目物品"));
  return (
    <>
      <datalist id="drop-items">
        {Array.from(items, ([id, name]) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
        {vanilla}
      </datalist>
      <datalist id="drop-tables">
        {tablePaths(snapshot)
          .filter((file) => file !== path)
          .map((file) => (
            <option key={file} value={file.slice(3)} />
          ))}
      </datalist>
    </>
  );
}

export function LootGuiEditor({
  path,
  doc,
  save,
  navigate,
}: { path: string; doc: Row; save: (doc: Row) => void; navigate: Navigate }) {
  const snapshot = useProjectStore((s) => s.snapshot);
  const selectFile = useProjectStore((s) => s.selectFile);
  const blocks = linkedBlocks(snapshot, path);
  const pools = rows(doc.pools) ? doc.pools : [];
  const count = pools.reduce((n, pool) => n + (rows(pool.entries) ? pool.entries.length : 0), 0);
  return (
    <div className="page editor-grid">
      <DropOptions path={path} />
      <div className="min-w-0 space-y-4">
        <div className="flex items-center gap-2">
          <Layers3 size={18} className="text-emerald-300" />
          <h2 className="font-semibold">奖池</h2>
          <button
            type="button"
            className="action primary ml-auto"
            onClick={() => save({ ...doc, pools: [...pools, newPool()] })}
          >
            <Plus size={16} />
            添加奖池
          </button>
        </div>
        {!pools.length && (
          <p className="surface py-12 text-center text-sm text-zinc-400">
            空表不会产生掉落。添加奖池开始配置。
          </p>
        )}
        {pools.map((pool, i) => {
          const entries = rows(pool.entries) ? pool.entries : [];
          const total = entries.reduce((sum, e) => sum + Number(e.weight ?? 1), 0);
          const odds = poolOdds(pool);
          const change = (next: Row | undefined) =>
            save({ ...doc, pools: replace(pools, i, next) });
          const setEntries = (list: Row[]) => change({ ...pool, entries: list });
          const rollsText = odds.rollsRange
            ? odds.rollsRange[0] === odds.rollsRange[1]
              ? String(odds.rollsRange[0])
              : odds.rollsRange[0] + "–" + odds.rollsRange[1]
            : "未指定";
          return (
            <details
              key={i}
              open
              data-component={`pool-${i}`}
              className="group/pool surface min-w-0 space-y-3"
            >
              <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2">
                <ChevronDown
                  size={16}
                  className="shrink-0 text-zinc-400 transition-transform group-open/pool:rotate-180"
                />
                <h2 className="font-semibold">奖池 {i + 1}</h2>
                <span className="chip">抽取 {rollsText} 次</span>
                <span className="chip">{entries.length} 个条目</span>
                <span className="chip">落空 {percent(Math.pow(odds.miss, odds.rolls))}%</span>
              </summary>
              <p className="text-xs leading-relaxed text-zinc-400">
                权重越大越容易被抽中。每次只抽一项，如果条件不满足就会落空。点「设置」修改条件和物品效果。
              </p>
              <div className="flex items-end gap-3">
                <div className="min-w-0 flex-1">
                  <RangeField
                    label="抽取次数"
                    value={pool.rolls ?? 1}
                    change={(rolls) => change({ ...pool, rolls })}
                  />
                </div>
                <button
                  type="button"
                  className="action danger"
                  aria-label={"删除奖池 " + (i + 1)}
                  onClick={() => {
                    if (window.confirm("删除奖池及其中的全部条目？")) change(undefined);
                  }}
                >
                  <Trash2 size={16} />
                  删除奖池
                </button>
              </div>
              <Rules field="conditions" row={pool} change={change} scope={`pool-${i}-conditions`} />
              {pool.functions !== undefined && (
                <Rules field="functions" row={pool} change={change} scope={`pool-${i}-functions`} />
              )}
              <div className="loot-table">
                <table aria-label={`奖池 ${i + 1} 掉落条目`} className="w-full table-fixed text-sm">
                  <thead className="text-left text-xs text-zinc-400">
                    <tr>
                      <th scope="col">掉落物品</th>
                      <th scope="col" className="w-32">数量</th>
                      <th scope="col" className="w-20">权重</th>
                      <th scope="col" className="w-20 text-right">抽中概率</th>
                      <th scope="col" className="w-16"><span className="sr-only">操作</span></th>
                    </tr>
                  </thead>
                  {entries.map((entry, j) => (
                    <Entry key={j} scope={`pool-${i}-entry-${j}`} path={path} entry={entry} total={total}
                      change={(next) => setEntries(replace(entries, j, next))}
                      remove={() => setEntries(replace(entries, j, undefined))} />
                  ))}
                </table>
                <div className="flex flex-wrap gap-1 border-t border-ink/10 pt-2">
                  <ItemPickButton label="添加掉落物品" className="action ghost-outline text-emerald-300"
                    change={(name) => setEntries([...entries, { type: "item", name, weight: 1 }])}>
                    <Plus size={15} />添加物品
                  </ItemPickButton>
                  <button className="action text-[13px]" type="button"
                    onClick={() => setEntries([...entries, { type: "empty", weight: 1 }])}>
                    <Plus size={14} />空掉落
                  </button>
                  <button className="action text-[13px]" type="button"
                    onClick={() => setEntries([...entries, { type: "loot_table", name: "", weight: 1 }])}>
                    <Plus size={14} />引用战利品表
                  </button>
                </div>
              </div>
            </details>
          );
        })}
      </div>
      <aside className="editor-aux editor-preview min-w-0 space-y-3">
        <DropPreview pools={pools} />
        <section className="surface space-y-4">
          <div className="flex items-center gap-3">
            <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-emerald-400/10 text-emerald-300">
              <Gift size={20} />
            </div>
            <div className="min-w-0">
              <h2 className="font-semibold">掉落概览</h2>
              <code className="block break-all text-xs text-zinc-400">{path.slice(3)}</code>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {[
              ["奖池", pools.length],
              ["掉落条目", count],
            ].map(([name, n]) => (
              <div key={name} className="rounded-lg bg-ink/4 p-3 text-xs text-zinc-400">
                {name}
                <strong className="mt-1 block text-xl text-zinc-100">{n}</strong>
              </div>
            ))}
          </div>
          <p className="text-xs leading-relaxed text-zinc-400">
            各奖池分别抽取。表格显示单次抽中概率，预览还会考虑抽取次数和可计算的条件。
          </p>
        </section>
        {!!blocks.length && (
          <section className="surface">
            <h2 className="mb-2 font-semibold">绑定方块 · {blocks.length}</h2>
            {blocks.map((file) => (
              <button
                key={file}
                type="button"
                className="action w-full justify-between px-0 text-emerald-300"
                onClick={() => {
                  selectFile(file);
                  navigate("blocks", "edit");
                }}
              >
                <span className="truncate">{file.slice(10)}</span>
                <ArrowUpRight size={16} />
              </button>
            ))}
          </section>
        )}
      </aside>
    </div>
  );
}
