import { and, count, eq, gte, isNull, or, sql, sum } from "drizzle-orm";
import { z } from "zod";
import { BillingError, unitsPerCent } from "./ai/pricing.js";
import { getDb } from "./db/index.js";
import { aiRequests, projects, users } from "./db/schema.js";
import { metadataBytes, storedFileUsage, storedHistoryBytes } from "./storage/snapshot.js";

const limit = z.number().int().min(0).max(2147483647);
export const quotaSchema = z.object({
  storageMiB: limit.min(1),
  aiDaily: limit,
  aiBudgetCents: limit,
  aiPerMinute: limit,
  aiConcurrent: limit,
});

export const quotaFields = {
  storageMiB: users.storageMiB,
  aiDaily: users.aiDaily,
  aiBudgetCents: users.aiBudgetCents,
  aiPerMinute: users.aiPerMinute,
  aiConcurrent: users.aiConcurrent,
};

type Transaction = Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0];

function storageTotals(current: unknown, history: unknown) {
  const projectBytes = Number(current ?? 0);
  const historyBytes = Number(history ?? 0);
  return { projectBytes, historyBytes, usedBytes: projectBytes + historyBytes };
}

// Serialize saves for one account, including concurrent writes to different projects.
export async function storageUsage(tx: Transaction, ownerId: string) {
  const [limits] = await tx
    .select(quotaFields)
    .from(users)
    .where(eq(users.id, ownerId))
    .for("update");
  if (!limits) throw new Error("找不到账号。");
  const owned = eq(projects.ownerId, ownerId);
  // Older projects have no recorded size. Read their asset sizes only once.
  const legacy = await tx
    .select()
    .from(projects)
    .where(and(owned, or(isNull(projects.storageBytes), isNull(projects.historyBytes))));
  for (const row of legacy) {
    const { id } = row;
    const storageBytes = row.storageBytes ?? (metadataBytes(row) + (await storedFileUsage(tx, id)).bytes);
    const historyBytes = row.historyBytes ?? await storedHistoryBytes(tx, id);
    await tx.update(projects).set({ storageBytes, historyBytes }).where(eq(projects.id, id));
  }
  const [total] = await tx
    .select({ bytes: sum(projects.storageBytes), history: sum(projects.historyBytes) })
    .from(projects)
    .where(owned);
  return { ...limits, ...storageTotals(total?.bytes, total?.history) };
}

const now = sql`statement_timestamp()`;
const midnight = sql`date_trunc('day', ${now}, 'Asia/Shanghai')`;
const minuteAgo = sql`${now} - interval '60 seconds'`;
const leaseEnd = sql`${now} + interval '2 minutes'`;
const today = sql`(${now} at time zone 'Asia/Shanghai')::date`;
const spentToday = sql`case when ${users.aiSpendDay} = ${today} then ${users.aiSpentUnits} else 0 end`;
const budgetError = "今日 AI 费用已达预算，北京时间零点重置。";

export async function checkBudget(userId: string) {
  const [user] = await getDb()
    .select({ budget: users.aiBudgetCents, spent: spentToday.mapWith(Number) })
    .from(users)
    .where(and(eq(users.id, userId), eq(users.disabled, false)));
  if (!user || user.spent >= user.budget * unitsPerCent) throw new BillingError(budgetError);
}

export async function chargeUsage(userId: string, units: number) {
  // The database adds each reported cost to the latest balance, including parallel tasks.
  await getDb()
    .update(users)
    .set({
      aiSpendDay: today,
      aiSpentUnits: sql`${spentToday} + ${units}`,
    })
    .where(eq(users.id, userId));
}

export async function accountUsage(userId: string) {
  const db = getDb();
  const [account] = await db
    .select({
      ...quotaFields,
      spent: spentToday.mapWith(Number),
      bytes: sum(projects.storageBytes),
      history: sum(projects.historyBytes),
      missing: sql<boolean>`count(${projects.id}) > least(count(${projects.storageBytes}), count(${projects.historyBytes}))`,
    })
    .from(users)
    .leftJoin(projects, eq(projects.ownerId, users.id))
    .where(eq(users.id, userId))
    .groupBy(users.id);
  if (!account) throw new Error("找不到账号。");
  const { spent, bytes, history, missing, ...limits } = account;
  // Only a legacy size backfill needs the same account lock as a project save.
  const usage = missing
    ? await db.transaction((tx) => storageUsage(tx, userId))
    : { ...limits, ...storageTotals(bytes, history) };
  const [today] = await db
    .select({ used: count() })
    .from(aiRequests)
    .where(and(eq(aiRequests.userId, userId), gte(aiRequests.startedAt, midnight)));
  return {
    ...usage,
    aiUsed: today?.used ?? 0,
    aiSpentUsd: spent / (100 * unitsPerCent),
  };
}

export function reserveAiRequest(userId: string) {
  return getDb().transaction(async (tx) => {
    const [limits] = await tx
      .select({ ...quotaFields, spent: spentToday.mapWith(Number) })
      .from(users)
      .where(and(eq(users.id, userId), eq(users.disabled, false)))
      .for("update");
    if (!limits || !limits.aiDaily || !limits.aiPerMinute || !limits.aiConcurrent) {
      return { error: "此账号已暂停使用 AI，请联系管理员。" };
    }
    if (limits.spent >= limits.aiBudgetCents * unitsPerCent) return { error: budgetError };
    const owned = eq(aiRequests.userId, userId);
    const { startedAt, activeUntil } = aiRequests;
    // Preserve the rolling minute and any running tasks across midnight.
    await tx
      .delete(aiRequests)
      .where(
        and(
          owned,
          sql`${startedAt} < least(${midnight}, ${minuteAgo})`,
          sql`(${activeUntil} is null or ${activeUntil} <= ${now})`,
        ),
      );
    const [used] = await tx
      .select({
        daily: sql`count(*) filter (where ${startedAt} >= ${midnight})`.mapWith(Number),
        recent: sql`count(*) filter (where ${startedAt} > ${minuteAgo})`.mapWith(Number),
        active: sql`count(*) filter (where ${activeUntil} > ${now})`.mapWith(Number),
      })
      .from(aiRequests)
      .where(owned);
    if (!used) throw new Error("无法读取 AI 用量。");
    if (used.daily >= limits.aiDaily) {
      return { error: `今日 AI 额度已用完（${limits.aiDaily} 次），北京时间零点重置。` };
    }
    if (used.active >= limits.aiConcurrent) {
      return { error: `最多同时运行 ${limits.aiConcurrent} 个 AI 任务，请等已有任务结束。` };
    }
    if (used.recent >= limits.aiPerMinute) {
      return { error: `每分钟最多发送 ${limits.aiPerMinute} 次 AI 请求，请稍后再试。` };
    }
    const [request] = await tx
      .insert(aiRequests)
      .values({ userId, startedAt: now, activeUntil: leaseEnd })
      .returning({ id: aiRequests.id });
    if (!request) throw new Error("无法记录 AI 用量。");
    return request;
  });
}

// Renew while the task runs. A crashed worker's slot expires without holding a DB connection.
export function trackAiRequest(id: string, controller: AbortController) {
  const db = getDb();
  const owned = eq(aiRequests.id, id);
  const timer = setInterval(async () => {
    try {
      const [active] = await db
        .update(aiRequests)
        .set({ activeUntil: leaseEnd })
        .where(and(owned, sql`${aiRequests.activeUntil} > ${now}`))
        .returning({ id: aiRequests.id });
      if (!active) controller.abort();
    } catch {
      controller.abort();
    }
  }, 30_000);
  return async () => {
    clearInterval(timer);
    await db
      .update(aiRequests)
      .set({ activeUntil: null })
      .where(owned)
      .catch(() => console.warn("AI 并发名额将于租期结束后释放。"));
  };
}
