import { TARGET_FORMAT_VERSION } from "@mc-studio/bedrock";
import { ArrowRight, ChevronDown, Layers3, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Field, NumberField } from "./DefinitionForm.js";
import { TradeCatalog, TradeItems, TradePreview } from "./TradeItems.js";
import { str, type Row } from "./blockLoot.js";
import {
  newGroup, newTier, newTrade, tierTrades, tradeTiers,
  type Trade, type TradeGroup, type TradeTier,
} from "./trade.js";

const tierExperience = [0, 10, 70, 150, 250];

function replace<T>(list: T[], index: number, next: T) {
  return list.map((old, i) => i === index ? next : old);
}

function TradeList({ trades, change }: { trades: Trade[]; change: (next: Trade[]) => void }) {
  return (
    <div className="space-y-3">
      {trades.map((trade, index) => {
        const patch = (fields: Partial<Trade>) => change(replace(trades, index, { ...trade, ...fields }));
        return (
          <details key={index} open={index === 0} data-outline={`交易 ${index + 1}`}
            data-keywords={[...trade.wants, ...trade.gives].map((slot) => slot.item).join(" ")}
            className="group/trade @container border-b border-ink/10">
            <summary className="flex cursor-pointer list-none items-center gap-2 rounded-xl p-3 text-sm hover:bg-ink/4">
              <span className="grid min-w-0 flex-1 grid-cols-[1fr_auto_1fr] items-center gap-2">
                <TradePreview slots={trade.wants} />
                <ArrowRight className="text-emerald-300" size={18} />
                <TradePreview slots={trade.gives} />
              </span>
              <ChevronDown size={16} className="shrink-0 text-zinc-400 group-open/trade:rotate-180" />
            </summary>
            <div className="space-y-4 border-t border-ink/8 p-3">
              <div className="grid gap-3 @lg:grid-cols-2">
                <TradeItems side="wants" slots={trade.wants} change={(wants) => patch({ wants })} />
                <TradeItems side="gives" slots={trade.gives} change={(gives) => patch({ gives })} />
              </div>
              <div className="grid grid-cols-2 gap-3 @lg:grid-cols-3">
                <NumberField label="补货前交易次数" min={1} value={Number(trade.max_uses ?? 12)}
                  onChange={(max_uses) => patch({ max_uses })} />
                <NumberField label="商人获得经验" value={Number(trade.trader_exp ?? 1)}
                  onChange={(trader_exp) => patch({ trader_exp })} />
                <label className="col-span-2 flex items-center gap-2 text-sm text-zinc-300 @lg:col-span-1">
                  <input type="checkbox" className="accent-emerald-500" checked={trade.reward_exp !== false}
                    onChange={(e) => patch({ reward_exp: e.target.checked })} />
                  玩家获得经验
                </label>
              </div>
              <div className="flex justify-end border-t border-ink/8 pt-2">
                <button type="button" className="action danger text-xs"
                  onClick={() => change(trades.filter((_, i) => i !== index))}>
                  <Trash2 size={14} />删除交易
                </button>
              </div>
            </div>
          </details>
        );
      })}
      <button type="button" className="action ghost-outline w-full"
        onClick={() => change([...trades, newTrade()])}>
        <Plus size={16} />添加交易
      </button>
    </div>
  );
}

function Groups({ groups, change }: { groups: TradeGroup[]; change: (next: TradeGroup[]) => void }) {
  return (
    <div className="space-y-4">
      {groups.map((group, index) => {
        const set = (next: TradeGroup) => change(replace(groups, index, next));
        const count = group.trades.length;
        const selected = Number(group.num_to_select ?? 1);
        return (
          <section key={index} className="surface space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <h3 className="font-semibold">交易组 {index + 1}</h3>
              <span className="chip">{count} 笔交易</span>
              <label className="flex items-center gap-2 text-sm text-zinc-300">
                随机抽取
                <select className="control" value={selected} disabled={!count}
                  onChange={(e) => set({ ...group, num_to_select: Number(e.target.value) })}>
                  {selected === -1 && <option value={-1}>全部</option>}
                  {group.trades.map((_, i) => <option key={i} value={i + 1}>{i + 1} 笔</option>)}
                  {(selected > count || (selected < 1 && selected !== -1)) &&
                    <option value={selected} disabled>{selected} 笔</option>}
                </select>
              </label>
              <button type="button" className="action danger ml-auto px-2" aria-label="删除交易组"
                onClick={() => {
                  if (!count || window.confirm("删除交易组及其中的全部交易？"))
                    change(groups.filter((_, i) => i !== index));
                }}>
                <Trash2 size={16} />
              </button>
            </div>
            {selected > count && count > 0 && (
              <p className="text-xs text-amber-300">抽取数量超过组内交易数，请调整。</p>
            )}
            <TradeList trades={group.trades} change={(trades) => {
              const next: TradeGroup = { ...group, trades };
              if (trades.length < count && selected > trades.length)
                next.num_to_select = Math.max(1, trades.length);
              set(next);
            }} />
          </section>
        );
      })}
      <button type="button" className="action ghost-outline w-full" onClick={() => change([...groups, newGroup()])}>
        <Plus size={16} />添加交易组
      </button>
    </div>
  );
}

function TierEditor({ tier, index, change, remove }: {
  tier: TradeTier;
  index: number;
  change: (tier: TradeTier) => void;
  remove: () => void;
}) {
  function switchMode() {
    if (tier.groups) {
      if (tier.groups.length && !window.confirm("将所有交易合并为固定交易？分组和抽取设置将被移除。")) return;
      change({ ...tier, groups: undefined, trades: tierTrades(tier) });
    } else {
      const trades = tier.trades ?? [];
      change({ ...tier, trades: undefined, groups: [{ num_to_select: Math.max(1, trades.length), trades }] });
    }
  }
  return (
    <div className="min-w-0 space-y-4">
      <section className="surface space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">等级 {index + 1}</h2>
          <button type="button" className="action danger text-xs" onClick={remove}>
            <Trash2 size={14} />删除等级
          </button>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <NumberField label="解锁所需商人总经验" value={Number(tier.total_exp_required ?? 0)}
            onChange={(total_exp_required) => change({ ...tier, total_exp_required })} />
          <Field label="交易方式">
            <select className="control" value={tier.groups ? "groups" : "trades"} onChange={switchMode}>
              <option value="trades">固定交易</option>
              <option value="groups">分组抽取</option>
            </select>
          </Field>
        </div>
      </section>
      {tier.groups ? (
        <Groups groups={tier.groups} change={(groups) => change({ ...tier, groups })} />
      ) : (
        <section className="surface">
          <TradeList trades={tier.trades ?? []} change={(trades) => change({ ...tier, trades })} />
        </section>
      )}
    </div>
  );
}

export function TradeGuiEditor({ doc, save }: { doc: Row; save: (doc: Row) => void }) {
  const [selected, setSelected] = useState(0);
  const tiers = tradeTiers(doc) ?? [];
  const index = Math.min(selected, tiers.length - 1);
  const current = tiers[index];
  const saveTiers = (next: TradeTier[]) => save({ ...doc, tiers: next });
  function addTier() {
    const previous = tiers.at(-1);
    const last = Number(previous?.total_exp_required ?? 0);
    const suggested = tierExperience[tiers.length];
    const experience = suggested !== undefined && suggested >= last ? suggested : last + 10;
    saveTiers([...tiers, newTier(false, experience)]);
    setSelected(tiers.length);
  }
  function removeTier() {
    if (!window.confirm("删除这个等级及其中的全部交易？")) return;
    saveTiers(tiers.filter((_, i) => i !== index));
    setSelected(Math.max(0, index - 1));
  }
  return (
    <div className="page editor-grid">
      <aside className="editor-aux surface space-y-3">
        <div className="flex items-center gap-2">
          <Layers3 size={18} className="text-emerald-300" />
          <h2 className="font-semibold">交易等级</h2>
          <span className="chip">{tiers.length}</span>
        </div>
        <div className="grid gap-1 sm:grid-cols-2 lg:grid-cols-1">
          {tiers.map((tier, i) => {
            const experience = Number(tier.total_exp_required ?? 0);
            const reversed = i > 0 && experience < Number(tiers[i - 1]?.total_exp_required ?? 0);
            return (
              <button key={i} type="button" data-outline={`等级 ${i + 1}`} data-detail={`${tierTrades(tier).length} 笔`} data-activate aria-pressed={i === index} onClick={() => setSelected(i)}
                className="action justify-between py-2 text-left">
                <span>等级 {i + 1}
                  <span className={"block text-xs " + (reversed ? "text-amber-300" : "text-zinc-400")}>
                    {i === 0 ? "始终解锁" : reversed ? "经验低于上一级" : experience + " 经验解锁"}
                  </span>
                </span>
                <span className="chip">{tierTrades(tier).length} 笔</span>
              </button>
            );
          })}
        </div>
        <button type="button" className="action primary w-full" onClick={addTier}>
          <Plus size={16} />添加等级
        </button>
        <details className="space-y-3 border-t border-ink/8 pt-3 text-sm">
          <summary className="cursor-pointer text-zinc-300">交易表设置</summary>
          <Field label="格式版本">
            <input className="control" value={str(doc.format_version)} placeholder={"选填，如 " + TARGET_FORMAT_VERSION}
              onChange={(e) => save({ ...doc, format_version: e.target.value || undefined })} />
          </Field>
          <Field label="选择权重">
            <input className="control" type="number" min={0} placeholder="选填" key={String(doc.weight)}
              defaultValue={String(doc.weight ?? "")}
              onBlur={(e) => {
                const input = e.currentTarget;
                if (!input.validity.valid) input.value = String(doc.weight ?? "");
                else if (input.value !== String(doc.weight ?? ""))
                  save({ ...doc, weight: input.value ? input.valueAsNumber : undefined });
              }} />
          </Field>
        </details>
        <a className="block text-xs text-emerald-300 hover:underline" target="_blank" rel="noreferrer"
          href="https://learn.microsoft.com/en-us/minecraft/creator/reference/content/tradetablereference/examples/tradetablecomponents/trade?view=minecraft-bedrock-stable">
          微软交易表文档 ↗
        </a>
      </aside>
      {current ? (
        <TradeCatalog>
          <TierEditor key={index} tier={current} index={index} remove={removeTier}
            change={(next) => saveTiers(replace(tiers, index, next))} />
        </TradeCatalog>
      ) : (
        <p className="surface py-16 text-center text-sm text-zinc-400">添加第一个等级，开始配置交易。</p>
      )}
    </div>
  );
}
