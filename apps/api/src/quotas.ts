import { and, count, eq, gte, isNull, sql, sum } from "drizzle-orm";
import { z } from "zod";
import { BillingError, unitsPerCent } from "./ai/pricing.js";
import { getDb } from "./db/index.js";
import { aiRequests, projects, users } from "./db/schema.js";
import { projectBytes } from "./storage/snapshot.js";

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
    .select({ id: projects.id })
    .from(projects)
    .where(and(owned, isNull(projects.storageBytes)));
  for (const { id } of legacy) {
    const [row] = await tx.select().from(projects).where(eq(projects.id, id));
    if (!row) continue;
    const storageBytes = await projectBytes(
      row.name,
      row.namespace,
      row.selectedPath,
      row.vfsSnapshot,
    );
    await tx.update(projects).set({ storageBytes }).where(eq(projects.id, id));
  }
  const [total] = await tx
    .select({ bytes: sum(projects.storageBytes) })
    .from(projects)
    .where(owned);
  return { ...limits, usedBytes: Number(total?.bytes ?? 0) };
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

export function accountUsage(userId: string) {
  return getDb().transaction(async (tx) => {
    const usage = await storageUsage(tx, userId);
    const [today] = await tx
      .select({ used: count() })
      .from(aiRequests)
      .where(and(eq(aiRequests.userId, userId), gte(aiRequests.startedAt, midnight)));
    const [balance] = await tx
      .select({ spent: spentToday.mapWith(Number) })
      .from(users)
      .where(eq(users.id, userId));
    return {
      ...usage,
      aiUsed: today?.used ?? 0,
      aiSpentUsd: (balance?.spent ?? 0) / (100 * unitsPerCent),
    };
  });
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
