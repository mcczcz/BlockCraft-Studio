import { ArrowDown, ArrowUp, GripVertical, ListOrdered } from "lucide-react";
import { useState } from "react";
import { isRow, obj, type Row } from "./blockLoot.js";
import { entityCatalog } from "./entityCatalog.js";

export function BehaviorOrder({ body, value, change }: {
  body: Row; value: Row; change: (next: Row) => void;
}) {
  const [drag, setDrag] = useState<number>();
  const entries = Object.entries(value)
    .filter(([key, raw]) => key.startsWith("minecraft:behavior.") && isRow(raw))
    .map(([key, raw]) => ({ key, priority: Number(obj(raw).priority ?? 0) }))
    .sort((a, b) => a.priority - b.priority);
  const available = { ...obj(body.components), ...value };
  const has = (id: string) => "minecraft:" + id in available;
  const keys = Object.keys(available);
  const hints: string[] = [];
  if (has("behavior.melee_attack") && !has("attack")) hints.push("近战缺少攻击伤害组件。");
  if (has("behavior.ranged_attack") && !has("shooter")) hints.push("远程攻击缺少发射器。");
  if ((has("behavior.melee_attack") || has("behavior.ranged_attack")) &&
      !keys.some((k) => k.startsWith("minecraft:behavior.") && k.includes("target")))
    hints.push("攻击行为未发现目标选择行为。");
  if (has("behavior.breed") && !has("breedable")) hints.push("繁殖行为缺少繁殖组件。");
  if (keys.some((k) => /behavior\.(random_stroll|follow_owner|random_fly|random_swim|melee_attack)/.test(k))
      && (!has("movement") || !keys.some((k) => k.startsWith("minecraft:navigation."))))
    hints.push("移动行为需要移动速度和对应的寻路组件。");
  if (!entries.length) return null;

  function move(from: number, to: number) {
    if (from === to) return;
    const ordered = [...entries];
    ordered.splice(to, 0, ...ordered.splice(from, 1));
    const next = { ...value };
    let last = -1;
    ordered.forEach(({ key }, i) => {
      const priority = Math.max(last + 1, entries[i]!.priority);
      if (priority !== obj(value[key]).priority) next[key] = { ...obj(value[key]), priority };
      last = priority;
    });
    change(next);
  }
  return (
    <details className="rounded-xl border border-ink/10 bg-zinc-950/30 p-3">
      <summary className="cursor-pointer text-sm font-medium">
        <ListOrdered size={16} className="mr-2 inline text-emerald-300" />
        行为优先级 · {entries.length} 项 {hints.length > 0 && <span className="text-amber-300"> · {hints.length} 条提示</span>}
      </summary>
      <p className="my-2 text-xs leading-5 text-zinc-400">数字越小越优先。拖动或点击箭头排序时，同级行为会依次分开。也可直接输入相同优先级。</p>
      {entries.map(({ key, priority }, i) => (
        <div key={key} className="flex items-center gap-2 border-t border-ink/8 py-2"
          onDragOver={(e) => e.preventDefault()} onDrop={(e) => {
            e.preventDefault();
            if (drag !== undefined) move(drag, i);
            setDrag(undefined);
          }}>
          <span draggable title="拖动排序" className="cursor-grab text-zinc-400"
            onDragStart={(e) => { e.dataTransfer.setData("text/plain", key); setDrag(i); }}
            onDragEnd={() => setDrag(undefined)}><GripVertical size={16} /></span>
          <input type="number" min={0} step={1} className="control w-16" aria-label={key + " 优先级"}
            defaultValue={priority} key={priority}
            onBlur={(e) => {
              if (!e.target.value || !e.target.validity.valid) e.target.value = String(priority);
              else if (e.target.valueAsNumber !== priority)
                change({ ...value, [key]: { ...obj(value[key]), priority: e.target.valueAsNumber } });
            }}
            onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm">{entityCatalog[key.slice(10)]?.label ?? key.slice(19)}</p>
            <p className="truncate font-mono text-xs text-zinc-400" title={key}>{key.slice(10)}</p>
          </div>
          <button type="button" className="action px-1" disabled={!i} aria-label="上移行为" onClick={() => move(i, i - 1)}><ArrowUp size={14} /></button>
          <button type="button" className="action px-1" disabled={i === entries.length - 1} aria-label="下移行为" onClick={() => move(i, i + 1)}><ArrowDown size={14} /></button>
        </div>
      ))}
      {!!hints.length && <div className="space-y-1 pt-2 text-xs text-amber-300">
        {hints.map((hint) => <p key={hint}>{hint}</p>)}
        <p className="text-zinc-400">按基础组件和当前组检查，其他组可能动态补齐。</p>
      </div>}
    </details>
  );
}
