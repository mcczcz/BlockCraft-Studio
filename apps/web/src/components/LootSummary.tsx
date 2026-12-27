import { useProjectStore } from "../store/projectStore.js";
import { ItemChip } from "./ItemChip.js";
import { readJson, rows } from "./blockLoot.js";
import { percent, poolOdds } from "./lootModel.js";

// 在方块或实体编辑器里直接列出绑定战利品表会掉什么，省得来回跳转确认。
export function LootSummary({ path }: { path: string }) {
  const snapshot = useProjectStore((s) => s.snapshot);
  const doc = readJson(snapshot, path);
  if (!doc) return <p className="text-xs text-amber-300">项目内找不到这张表，请核对路径。</p>;
  const pools = rows(doc.pools) ? doc.pools : [];
  if (!pools.length) return <p className="text-xs text-zinc-400">空表：触发时不掉落任何物品。</p>;
  const odds = pools.map(poolOdds);
  const drops = odds.flatMap((pool) => pool.entries.map((entry) => ({ entry, rolls: pool.rolls })));
  const items = drops.filter(({ entry }) => entry.type === "item" && entry.name);
  const miss = odds.reduce((product, pool) => product * Math.pow(pool.miss, pool.rolls), 1);
  if (!items.length) return <p className="text-xs text-amber-300">这张表不会掉落物品。</p>;
  return (
    <div className="space-y-2">
      {items.map(({ entry, rolls }, index) => {
        const hit = rolls > 0 ? 1 - Math.pow(1 - entry.chance, rolls) : 0;
        return (
          <div key={index} className="flex min-w-0 items-center gap-2 text-sm">
            <ItemChip id={entry.name} size={20} className="min-w-0 flex-1" />
            <span className="shrink-0 text-xs text-zinc-400">
              {entry.min === entry.max ? `× ${entry.min}` : `× ${entry.min}–${entry.max}`}
            </span>
            <span className="w-12 shrink-0 text-right text-xs tabular-nums">{percent(hit)}%</span>
          </div>
        );
      })}
      {miss > 0.0005 && (
        <p className="text-xs text-zinc-400">另有 {percent(miss)}% 概率什么都不掉</p>
      )}
    </div>
  );
}
