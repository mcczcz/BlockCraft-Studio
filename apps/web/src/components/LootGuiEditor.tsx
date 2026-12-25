import { ArrowUpRight, Gift, Layers3, Plus, Trash2 } from "lucide-react";
import { useMemo } from "react";
import { useProjectStore } from "../store/projectStore.js";
import { useVanilla } from "../vanilla.js";
import type { Navigate } from "../workspace.js";
import { RangeField, Rules } from "./LootRules.js";
import { Field, NumberField } from "./DefinitionForm.js";
import { type Row, linkedBlocks, newPool, rows, str, tablePaths } from "./blockLoot.js";

function replace(list: Row[], index: number, next: Row | undefined) {
  if (!next) return list.filter((_, i) => i !== index);
  if (index < 0) return [...list, next];
  return list.map((row, i) => (i === index ? next : row));
}

const types: Record<string, string> = { item: "物品", loot_table: "引用战利品表", empty: "空掉落" };
function Entry({
  entry,
  total,
  change,
  remove,
  path,
}: { entry: Row; total: number; change: (entry: Row) => void; remove: () => void; path: string }) {
  const type = str(entry.type);
  const weight = Number(entry.weight ?? 1);
  function setType(next: string) {
    change({
      ...entry,
      type: next,
      name: next === "item" ? "minecraft:stone" : next === "loot_table" ? "" : undefined,
    });
  }
  return (
    <div className="space-y-3 rounded-xl border border-ink/10 bg-zinc-950/40 p-3 sm:p-4">
      <div className="flex items-center gap-2">
        <select
          className="control flex-1"
          aria-label="条目类型"
          value={type}
          onChange={(e) => setType(e.target.value)}
        >
          {!types[type] && (
            <option value={type} disabled>
              {type || "未知类型"}
            </option>
          )}
          {Object.entries(types).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
        {total > 0 && Number.isFinite(weight) && (
          <span title="仅按权重计算，不含条件和幸运修正" className="chip text-emerald-300">
            {Number(((weight / total) * 100).toFixed(1))}% 权重
          </span>
        )}
        <button
          type="button"
          aria-label="删除掉落条目"
          className="action danger px-2"
          onClick={remove}
        >
          <Trash2 size={16} />
        </button>
      </div>
      {(type === "item" || type === "loot_table") && (
        <>
          <Field label={type === "item" ? "物品或方块 ID" : "战利品表路径"}>
            <input
              className="control"
              spellCheck={false}
              autoCapitalize="off"
              list={type === "item" ? "drop-items" : "drop-tables"}
              placeholder={type === "item" ? "minecraft:diamond" : "loot_tables/blocks/ore.json"}
              value={str(entry.name)}
              onChange={(e) => change({ ...entry, name: e.target.value })}
            />
          </Field>
          {!str(entry.name).trim() && (
            <p className="text-xs text-amber-300">请填写或选择掉落目标。</p>
          )}
          {type === "loot_table" && entry.name === path.slice(3) && (
            <p role="alert" className="text-xs text-red-300">
              不能引用当前战利品表，请更换路径。
            </p>
          )}
        </>
      )}
      {!types[type] && <p className="text-xs text-amber-300">此条目的详细配置请在 JSON 中编辑。</p>}
      <div className="grid grid-cols-2 items-start gap-3">
        <NumberField
          label="权重"
          min={1}
          value={weight}
          onChange={(n) => change({ ...entry, weight: n })}
        />
      </div>
      <Rules field="conditions" row={entry} change={change} />
      {(type === "item" || entry.functions !== undefined) && (
        <Rules field="functions" row={entry} change={change} />
      )}
    </div>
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
    <div className="page grid items-start gap-4 lg:grid-cols-[minmax(16rem,1fr)_minmax(0,2fr)] lg:gap-6">
      <DropOptions path={path} />
      <div className="min-w-0 space-y-4 lg:sticky lg:top-5">
        <section className="surface space-y-4">
          <div className="flex items-center gap-3">
            <div className="grid size-12 shrink-0 place-items-center rounded-xl bg-emerald-400/10 text-emerald-300">
              <Gift size={25} />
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
            各奖池独立抽取。每次抽取按符合条件的条目权重选择一项，空掉落也参与抽取。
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
      </div>
      <div className="min-w-0 space-y-4">
        <div className="flex items-center gap-2">
          <Layers3 size={18} className="text-emerald-300" />
          <h2 className="font-semibold">奖池设置</h2>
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
          const change = (next: Row | undefined) =>
            save({ ...doc, pools: replace(pools, i, next) });
          const setEntries = (list: Row[]) => change({ ...pool, entries: list });
          return (
            <section className="surface space-y-4" key={i}>
              <div className="flex items-center justify-between">
                <h3 className="font-semibold">奖池 {i + 1}</h3>
                <button
                  type="button"
                  className="action danger px-2"
                  aria-label={"删除奖池 " + (i + 1)}
                  onClick={() => {
                    if (window.confirm("删除奖池及其中的全部条目？")) change(undefined);
                  }}
                >
                  <Trash2 size={16} />
                </button>
              </div>
              <RangeField
                label="抽取次数"
                value={pool.rolls ?? 1}
                change={(rolls) => change({ ...pool, rolls })}
              />
              <Rules field="conditions" row={pool} change={change} />
              {pool.functions !== undefined && (
                <Rules field="functions" row={pool} change={change} />
              )}
              <div className="flex items-center justify-between border-t border-ink/8 pt-3">
                <h4 className="text-sm font-medium">掉落条目 · {entries.length}</h4>
                <button
                  className="action ghost-outline"
                  type="button"
                  onClick={() =>
                    setEntries([...entries, { type: "item", name: "minecraft:stone", weight: 1 }])
                  }
                >
                  <Plus size={16} />
                  添加条目
                </button>
              </div>
              {entries.map((entry, j) => (
                <Entry
                  key={j}
                  path={path}
                  entry={entry}
                  total={total}
                  change={(next) => setEntries(replace(entries, j, next))}
                  remove={() => setEntries(replace(entries, j, undefined))}
                />
              ))}
            </section>
          );
        })}
      </div>
    </div>
  );
}
