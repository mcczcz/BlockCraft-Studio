import type { VfsSnapshot } from "@mc-studio/bedrock";
import { type Row, obj, readJson, rows, str } from "./blockLoot.js";
import { entityInfo, entityPaths } from "./entity.js";

export const isTradeTable = (path: string) => /^BP\/trading\/.+\.json$/i.test(path);
export const tradeTemplates = [
  { label: "固定交易", hint: "1 颗绿宝石换 6 个面包" },
  { label: "随机分组", hint: "从两笔交易中抽取一笔" },
  { label: "空表", hint: "自行添加交易等级" },
];

export type Trade = Row & { wants: Row[]; gives: Row[] };
export type TradeGroup = Row & { trades: Trade[] };
export type TradeTier = Row & { groups?: TradeGroup[]; trades?: Trade[] };

export function newTrade(item = "minecraft:bread", quantity = 6): Trade {
  return {
    wants: [{ item: "minecraft:emerald", quantity: 1, price_multiplier: 0.05 }],
    gives: [{ item, quantity }],
    trader_exp: 1,
    max_uses: 12,
    reward_exp: true,
  };
}

export function newGroup(random = false): TradeGroup {
  return {
    num_to_select: 1,
    trades: random ? [newTrade(), newTrade("minecraft:apple", 4)] : [newTrade()],
  };
}

export function newTier(random = false, experience = 0): TradeTier {
  return random
    ? { total_exp_required: experience, groups: [newGroup(true)] }
    : { total_exp_required: experience, trades: [newTrade()] };
}

function validSlots(value: unknown) {
  return rows(value) && value.every((slot) => slot.choice === undefined || rows(slot.choice));
}

function validTrades(value: unknown): value is Trade[] {
  return rows(value) && value.every((trade) => validSlots(trade.wants) && validSlots(trade.gives));
}

export function tradeTiers(doc: Row | undefined): TradeTier[] | undefined {
  if (!rows(doc?.tiers)) return;
  const valid = doc.tiers.every((tier): tier is TradeTier =>
    tier.groups === undefined
      ? validTrades(tier.trades)
      : tier.trades === undefined && rows(tier.groups) && tier.groups.every((g) => validTrades(g.trades)),
  );
  if (valid) return doc.tiers;
}

export function tierTrades(tier: TradeTier) {
  return tier.trades ?? tier.groups?.flatMap((group) => group.trades) ?? [];
}

export function tradeInfo(file: string, doc: Row | undefined) {
  const tiers = tradeTiers(doc);
  const trades = tiers?.flatMap(tierTrades) ?? [];
  const items = trades.flatMap(({ wants, gives }) =>
    [...wants, ...gives].flatMap((slot) =>
      rows(slot.choice) ? slot.choice.map((item) => str(item.item)) : str(slot.item),
    ),
  );
  return {
    file,
    doc,
    title: file.split("/").pop()!.replace(/\.json$/i, ""),
    detail: `${tiers?.length ?? 0} 个等级 · ${trades.length} 笔交易`,
    valid: !!tiers,
    keywords: [file, ...items].join(" ").toLowerCase(),
  };
}

export function linkedTraders(snapshot: VfsSnapshot, path: string) {
  return Object.keys(snapshot.files).filter((file) => {
    if (!entityPaths.entities(file)) return false;
    const { components, body } = entityInfo(readJson(snapshot, file), "entities");
    const groups = Object.values(obj(body.component_groups)).map(obj);
    return [components, ...groups].some((group) =>
      ["minecraft:trade_table", "minecraft:economy_trade_table"].some(
        (key) => obj(group[key]).table === path.slice(3),
      ),
    );
  });
}
