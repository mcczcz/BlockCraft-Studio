import { randomUUID } from "node:crypto";
import {
  TARGET_BEDROCK_VERSION,
  type VfsEntry,
  type VfsPatch,
  normalizeVfsPath,
} from "@mc-studio/bedrock";
import { and, count, desc, eq, sql } from "drizzle-orm";
import { Hono } from "hono";
import { getConnInfo } from "@hono/node-server/conninfo";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import {
  credentials,
  currentUser,
  hashPassword,
  publicFields,
  signIn,
  signOut,
  verifyPassword,
} from "./auth.js";
import { getDb } from "./db/index.js";
import { removeCloudData } from "./storage/remove.js";
import { projectCommitChanges, projectCommits, projectFiles, projects, sessions, users } from "./db/schema.js";
import { accountUsage, quotaFields, quotaSchema, storageUsage } from "./quotas.js";
import {
  cleanAssets,
  cleanReplacedAssets,
  currentRecordBytes,
  fileBatches,
  hydrateSnapshot,
  metadataBytes,
  patchBytes,
  persistPatch,
  retainedBytes,
  storedFileUsage,
} from "./storage/snapshot.js";

const commitLimit = 50;
const summary = {
  id: projects.id,
  projectName: projects.name,
  namespace: projects.namespace,
  updatedAt: projects.updatedAt,
  revision: projects.revision,
};
const account = { ...publicFields, disabled: users.disabled, ...quotaFields };
const uuid = z.string().uuid();
const loginAttempts = new Map<string, { count: number; expiresAt: number }>();
const loginWindowMs = 60_000;
const loginBucketLimit = 20_000;
const dummyPasswordHash = "00000000000000000000000000000000:" + "0".repeat(128);
let loginChecks = 0;

function allowLogin(keys: string[]) {
  const now = Date.now();
  if (++loginChecks % 128 === 0) {
    for (const [key, entry] of loginAttempts) {
      if (entry.expiresAt <= now) loginAttempts.delete(key);
    }
  }
  for (const key of keys) {
    const entry = loginAttempts.get(key);
    if (entry && entry.expiresAt > now && entry.count >= (key.startsWith("ip:") ? 60 : 10)) {
      return false;
    }
  }
  for (const key of keys) {
    const entry = loginAttempts.get(key);
    loginAttempts.set(key, {
      count: entry && entry.expiresAt > now ? entry.count + 1 : 1,
      expiresAt: entry && entry.expiresAt > now ? entry.expiresAt : now + loginWindowMs,
    });
  }
  while (loginAttempts.size > loginBucketLimit) {
    const oldest = loginAttempts.keys().next().value;
    if (oldest === undefined) break;
    loginAttempts.delete(oldest);
  }
  return true;
}

function validPatch(patch: VfsPatch) {
  try {
    return Object.entries(patch.files).every(
      ([path, file]) =>
        normalizeVfsPath(path) === path &&
        (file === null || file.kind === "text" || z.string().base64().safeParse(file.base64).success),
    );
  } catch {
    return false;
  }
}

export function cloudRoutes(entrySchema: z.ZodType<VfsEntry>) {
  const projectSchema = z
    .object({
      projectName: z.string().min(1),
      namespace: z.string().min(1),
      selectedPath: z.string().nullable(),
      patch: z
        .object({ version: z.literal(1), files: z.record(z.string(), entrySchema.nullable()) })
        .refine(validPatch),
      revision: uuid.nullable(),
      commitMessage: z.string().trim().min(1).max(200).optional(),
    })
    .strict();
  type User = NonNullable<Awaited<ReturnType<typeof currentUser>>>;
  const api = new Hono<{ Variables: { user: User } }>();

  api.use("*", async (c, next) => {
    c.header("Cache-Control", "no-store");
    if (c.req.method === "OPTIONS" || c.req.header("X-Studio-Client") !== "web") {
      return c.json({ error: "请通过本站访问。" }, 403);
    }
    await next();
  });
  api.use("/auth/*", bodyLimit({ maxSize: 4096 }));
  api.get("/auth/me", async (c) => c.json({ user: await currentUser(c) }));
  api.post("/auth/login", async (c) => {
    const parsed = credentials.safeParse(await c.req.json());
    if (!parsed.success) return c.json({ error: "用户名或密码错误。" }, 401);
    const { username, password } = parsed.data;
    const address = getConnInfo(c).remote.address ?? "unknown";
    const keys = ["ip:" + address, "pair:" + address + ":" + username.toLowerCase()];
    if (!allowLogin(keys)) return c.json({ error: "登录尝试过多，请一分钟后再试。" }, 429);
    const [record] = await getDb().select().from(users).where(eq(users.username, username));
    const verified = record && !record.disabled
      ? await verifyPassword(password, record.passwordHash)
      : (await verifyPassword(password, dummyPasswordHash), false);
    if (!record || record.disabled || !verified) {
      return c.json({ error: "用户名或密码错误。" }, 401);
    }
    for (const key of keys) loginAttempts.delete(key);
    const user = { id: record.id, username: record.username, role: record.role };
    await signIn(c, user);
    return c.json({ user });
  });

  api.post("/auth/logout", async (c) => {
    const user = await currentUser(c);
    // An expired session can be cleared, but a stale tab must not sign out another account.
    if (user && user.id !== c.req.header("X-Studio-User")) {
      return c.json({ error: "账号已切换，请刷新页面。" }, 401);
    }
    await signOut(c);
    return c.json({ ok: true });
  });

  api.use("*", async (c, next) => {
    const user = await currentUser(c);
    if (!user || user.id !== c.req.header("X-Studio-User")) {
      return c.json({ error: "登录已失效或账号已切换，请重新登录原账号。" }, 401);
    }
    c.set("user", user);
    await next();
  });
  api.use("/admin/*", async (c, next) => {
    if (c.var.user.role !== "admin") return c.json({ error: "需要管理员权限。" }, 403);
    await next();
  });
  api.use("/admin/*", bodyLimit({ maxSize: 4096 }));
  api.put("/admin/users/:id/quotas", async (c) => {
    const id = c.req.param("id");
    const input = quotaSchema.safeParse(await c.req.json());
    if (!uuid.safeParse(id).success || !input.success) {
      return c.json({ error: "云端空间至少 1 MiB，AI 限额不能为负数，美元预算最多两位小数。" }, 400);
    }
    const [updated] = await getDb().update(users).set(input.data)
      .where(eq(users.id, id)).returning(account);
    if (!updated) return c.json({ error: "找不到该账号。" }, 404);
    return c.json(updated);
  });
  api.get("/admin/users", async (c) =>
    c.json(await getDb().select(account).from(users).orderBy(desc(users.createdAt))),
  );
  api.post("/admin/users", async (c) => {
    const parsed = credentials.safeParse(await c.req.json());
    if (!parsed.success) return c.json({ error: "用户名需 1–64 位，密码需 8–256 位。" }, 400);
    const [created] = await getDb()
      .insert(users)
      .values({
        username: parsed.data.username,
        passwordHash: await hashPassword(parsed.data.password),
        role: "member",
      })
      .onConflictDoNothing()
      .returning(account);
    if (!created) return c.json({ error: "用户名已存在。" }, 409);
    return c.json(created, 201);
  });
  api.patch("/admin/users/:id", async (c) => {
    const id = c.req.param("id");
    const parsed = z.object({ disabled: z.boolean() }).safeParse(await c.req.json());
    if (!parsed.success || !uuid.safeParse(id).success)
      return c.json({ error: "账号参数错误。" }, 400);
    const updated = await getDb().transaction(async (tx) => {
      const [row] = await tx
        .update(users)
        .set(parsed.data)
        .where(and(eq(users.id, id), eq(users.role, "member")))
        .returning(account);
      if (row?.disabled) await tx.delete(sessions).where(eq(sessions.userId, id));
      return row;
    });
    if (!updated) return c.json({ error: "找不到普通账号。" }, 404);
    return c.json(updated);
  });

  api.get("/usage", async (c) => c.json(await accountUsage(c.var.user.id)));

  api.get("/projects", async (c) => {
    const rows = await getDb()
      .select(summary)
      .from(projects)
      .where(eq(projects.ownerId, c.var.user.id))
      .orderBy(desc(projects.updatedAt));
    return c.json(rows.map((row) => ({ ...row, updatedAt: row.updatedAt.getTime() })));
  });
  api.get("/projects/:id", async (c) => {
    const id = c.req.param("id");
    if (!uuid.safeParse(id).success) return c.json({ error: "项目编号错误。" }, 400);
    const project = await getDb().transaction(async (tx) => {
      const [row] = await tx
        .select()
        .from(projects)
        .where(and(eq(projects.id, id), eq(projects.ownerId, c.var.user.id)))
        .for("share");
      if (!row) return null;
      const rows = await tx.select().from(projectFiles).where(eq(projectFiles.projectId, id));
      return {
        projectName: row.name,
        namespace: row.namespace,
        selectedPath: row.selectedPath,
        snapshot: await hydrateSnapshot(rows),
        revision: row.revision,
      };
    });
    if (!project) return c.json({ error: "找不到云端项目。" }, 404);
    return c.json(project);
  });

  api.delete("/projects/:id", bodyLimit({ maxSize: 1024 }), async (c) => {
    const id = c.req.param("id");
    const input = z.object({ activeProjectId: uuid, revision: uuid }).safeParse(await c.req.json());
    if (!uuid.safeParse(id).success || !input.success) {
      return c.json({ error: "请确认要删除的云端项目。" }, 400);
    }
    if (input.data.activeProjectId === id) {
      return c.json({ error: "请先切换到其他项目，再删除此项目。" }, 409);
    }
    const failure = await removeCloudData(c.var.user.id, id, { revision: input.data.revision });
    if (failure) return c.json({ error: failure.error }, failure.status);
    return c.json({ ok: true });
  });
  api.delete("/projects/:id/commits/:commitId", async (c) => {
    const { id, commitId } = c.req.param();
    if (!uuid.safeParse(id).success || !uuid.safeParse(commitId).success) {
      return c.json({ error: "版本编号错误。" }, 400);
    }
    const failure = await removeCloudData(c.var.user.id, id, { commitId });
    if (failure) return c.json({ error: failure.error }, failure.status);
    return c.json({ ok: true });
  });
  api.put(
    "/projects/:id",
    bodyLimit({
      maxSize: 64 * 1024 * 1024,
      onError: (c) => c.json({ error: "项目数据超过 64 MiB，请先导出备份。" }, 413),
    }),
    async (c) => {
      const id = c.req.param("id");
      const ownerId = c.var.user.id;
      const input = projectSchema.safeParse(await c.req.json());
      if (!uuid.safeParse(id).success || !input.success)
        return c.json({ error: "项目数据格式错误。" }, 400);
      const { projectName, namespace, selectedPath, patch, revision, commitMessage } = input.data;
      const owned = and(eq(projects.id, id), eq(projects.ownerId, ownerId));
      const created: string[] = [];
      const replaced: string[] = [];
      const metadata = { name: projectName, namespace, selectedPath };
      const incoming = patchBytes(patch);
      const db = getDb();
      const saved = await db
        .transaction(async (tx) => {
          const { usedBytes, storageMiB } = await storageUsage(tx, ownerId);
          const [old] = await tx.select().from(projects).where(owned).for("update");
          if ((old?.revision ?? null) !== revision) return null;

          if (commitMessage && old) {
            const [versions] = await tx.select({ total: count() }).from(projectCommits)
              .where(eq(projectCommits.projectId, id));
            if (versions && versions.total >= commitLimit) {
              return { error: "每个项目最多保留 " + commitLimit + " 个云端版本，请手动删除旧版本。", status: 422 as const };
            }
          }
          let growth = metadataBytes(metadata) + incoming.bytes;
          let recordGrowth = incoming.recordBytes;
          let historyGrowth = 0;
          if (old) {
            growth -= metadataBytes(old);
            for (const paths of fileBatches(patch)) {
              const previous = await storedFileUsage(tx, id, paths);
              growth -= previous.bytes;
              recordGrowth -= previous.recordBytes;
              historyGrowth += await retainedBytes(tx, previous.assets);
              replaced.push(...previous.assets.keys());
            }
          }
          if (commitMessage) {
            const records = (old ? await currentRecordBytes(tx, id) : 0) + recordGrowth;
            historyGrowth += metadataBytes(metadata) + Buffer.byteLength(commitMessage) + records;
          }
          const totalGrowth = growth + historyGrowth;
          if (totalGrowth > 0 && usedBytes + totalGrowth > storageMiB * 1024 * 1024) {
            return {
              error: `云端空间不足（配额 ${storageMiB} MiB）。请清理项目或历史版本，或联系管理员增加额度。`,
              status: 413 as const,
            };
          }
          const values = {
            ...metadata,
            storageBytes: (old?.storageBytes ?? 0) + growth,
            historyBytes: (old?.historyBytes ?? 0) + historyGrowth,
            targetVersion: TARGET_BEDROCK_VERSION,
            revision: randomUUID(),
            updatedAt: new Date(),
          };
          const [row] = old
            ? await tx.update(projects).set(values).where(owned).returning(summary)
            : await tx
                .insert(projects)
                .values({ ...values, id, ownerId })
                .onConflictDoNothing()
                .returning(summary);
          if (!row) return null;
          await persistPatch(tx, ownerId, id, patch, created);
          if (!commitMessage) return row;
          const commit = await tx.insert(projectCommits).values({
            projectId: id,
            parentId: old?.currentCommitId ?? null,
            message: commitMessage ?? "自动保存",
            projectName,
            namespace,
            selectedPath,
            fullSnapshot: true,
            createdBy: ownerId,
          }).returning({ id: projectCommits.id });
          const commitId = commit[0]?.id;
          if (!commitId) throw new Error("无法创建云端提交。");
          await tx.execute(sql`
            insert into ${projectCommitChanges} (commit_id, path, kind, content, asset_key, deleted)
            select ${commitId}, path, kind, content, asset_key, false
            from ${projectFiles} where project_id = ${id}
          `);
          await tx.update(projects).set({ currentCommitId: commitId }).where(owned);
          return row;
        })
        .catch(async (error) => {
          await cleanAssets(created);
          throw error;
        });
      if (!saved) {
        return c.json({ error: "云端已有更新，请另存副本以保留当前修改。" }, 409);
      }
      if ("error" in saved) return c.json({ error: saved.error }, saved.status);
      if (replaced.length) await cleanReplacedAssets(db, replaced);
      return c.json({ ...saved, updatedAt: saved.updatedAt.getTime() });
    },
  );
  api.get("/projects/:id/commits", async (c) => {
    const id = c.req.param("id");
    if (!uuid.safeParse(id).success) return c.json({ error: "项目编号错误。" }, 400);
    const rows = await getDb().select({
      id: projectCommits.id,
      parentId: projectCommits.parentId,
      message: projectCommits.message,
      projectName: projectCommits.projectName,
      namespace: projectCommits.namespace,
      selectedPath: projectCommits.selectedPath,
      createdAt: projectCommits.createdAt,
    }).from(projectCommits).innerJoin(projects, eq(projectCommits.projectId, projects.id))
      .where(and(eq(projectCommits.projectId, id), eq(projects.ownerId, c.var.user.id)))
      .orderBy(desc(projectCommits.createdAt));
    return c.json(rows.map((row) => ({ ...row, createdAt: row.createdAt.getTime() })));
  });
  api.get("/projects/:id/commits/:commitId", async (c) => {
    const id = c.req.param("id");
    const commitId = c.req.param("commitId");
    if (!uuid.safeParse(id).success || !uuid.safeParse(commitId).success)
      return c.json({ error: "提交编号错误。" }, 400);
    // Keep referenced assets alive through hydration if another tab deletes a version.
    return getDb().transaction(async (db) => {
      const [project] = await db.select({ revision: projects.revision }).from(projects)
        .where(and(eq(projects.id, id), eq(projects.ownerId, c.var.user.id))).for("share");
      if (!project) return c.json({ error: "找不到云端项目。" }, 404);
      const [target] = await db.select().from(projectCommits)
        .where(and(eq(projectCommits.id, commitId), eq(projectCommits.projectId, id)));
      if (!target) return c.json({ error: "找不到云端提交。" }, 404);

      const files: (typeof projectFiles.$inferSelect)[] = [];
      // Full snapshots need one file query. Only deltas require walking parents, newest first.
      let commit = target;
      const seen = new Set<string>();
      while (true) {
        const changes = await db.select().from(projectCommitChanges)
          .where(eq(projectCommitChanges.commitId, commit.id));
        for (const { path, kind, content, assetKey, deleted } of changes) {
          if (seen.has(path)) continue;
          if (!commit.fullSnapshot) seen.add(path);
          if (!deleted && kind) files.push({ projectId: id, path, kind, content, assetKey });
        }
        if (commit.fullSnapshot || !commit.parentId) break;
        const [parent] = await db.select().from(projectCommits)
          .where(and(eq(projectCommits.projectId, id), eq(projectCommits.id, commit.parentId)));
        if (!parent) throw new Error("找不到云端父提交。");
        commit = parent;
      }
      return c.json({
        projectName: target.projectName,
        namespace: target.namespace,
        selectedPath: target.selectedPath,
        snapshot: await hydrateSnapshot(files),
        revision: project.revision,
        commitId,
        message: target.message,
        createdAt: target.createdAt.getTime(),
      });
    });
  });
  return api;
}
