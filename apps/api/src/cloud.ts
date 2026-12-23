import { randomUUID } from "node:crypto";
import {
  TARGET_BEDROCK_VERSION,
  type VfsEntry,
  type VfsPatch,
  normalizeVfsPath,
} from "@mc-studio/bedrock";
import { and, desc, eq, inArray } from "drizzle-orm";
import { Hono } from "hono";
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
import { projectCommitChanges, projectCommits, projectFiles, projects, sessions, users } from "./db/schema.js";
import { accountUsage, quotaFields, quotaSchema, storageUsage } from "./quotas.js";
import {
  cleanAssets,
  fileBatches,
  hydrateSnapshot,
  metadataBytes,
  patchBytes,
  persistPatch,
  storedFileUsage,
} from "./storage/snapshot.js";

const summary = {
  id: projects.id,
  projectName: projects.name,
  namespace: projects.namespace,
  updatedAt: projects.updatedAt,
  revision: projects.revision,
};
const account = { ...publicFields, disabled: users.disabled, ...quotaFields };
const uuid = z.string().uuid();
const loginAttempts = new Map<string, number>();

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
  api.onError((err, c) => {
    if (err instanceof SyntaxError) return c.json({ error: "请求格式错误。" }, 400);
    return c.json({ error: "无法访问云端数据，请检查数据库和素材目录。" }, 503);
  });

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
    const attempts = loginAttempts.get(username) ?? 0;
    if (attempts >= 10) return c.json({ error: "登录尝试过多，请一分钟后再试。" }, 429);
    if (!attempts) setTimeout(() => loginAttempts.delete(username), 60000).unref();
    loginAttempts.set(username, attempts + 1);
    const [record] = await getDb().select().from(users).where(eq(users.username, username));
    if (!record || record.disabled || !(await verifyPassword(password, record.passwordHash))) {
      return c.json({ error: "用户名或密码错误。" }, 401);
    }
    loginAttempts.delete(username);
    const user = { id: record.id, username: record.username, role: record.role };
    await signIn(c, user);
    return c.json({ user });
  });

  api.use("*", async (c, next) => {
    const user = await currentUser(c);
    if (!user || user.id !== c.req.header("X-Studio-User")) {
      return c.json({ error: "登录已失效或账号已切换，请重新登录原账号。" }, 401);
    }
    c.set("user", user);
    await next();
  });
  api.post("/auth/logout", async (c) => {
    await signOut(c);
    return c.json({ ok: true });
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
      const metadata = { name: projectName, namespace, selectedPath };
      const incomingBytes = metadataBytes(metadata) + patchBytes(patch);
      const saved = await getDb()
        .transaction(async (tx) => {
          const { usedBytes, storageMiB } = await storageUsage(tx, ownerId);
          const [old] = await tx.select().from(projects).where(owned).for("update");
          if ((old?.revision ?? null) !== revision) return null;

          let growth = incomingBytes;
          if (old) {
            growth -= metadataBytes(old);
            for (const paths of fileBatches(patch)) {
              const previous = await storedFileUsage(tx, id, paths);
              growth -= previous.bytes;
            }
          }
          if (growth > 0 && usedBytes + growth > storageMiB * 1024 * 1024) {
            return {
              error: `云端空间不足（配额 ${storageMiB} MiB）。请缩减项目或联系管理员增加额度。`,
            };
          }
          const values = {
            ...metadata,
            storageBytes: (old?.storageBytes ?? 0) + growth,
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
          const changedPaths = (await tx.select({ path: projectFiles.path }).from(projectFiles).where(eq(projectFiles.projectId, id))).map((row) => row.path);
          if (changedPaths.length) {
            const rows = await tx.select().from(projectFiles).where(
              and(eq(projectFiles.projectId, id), inArray(projectFiles.path, changedPaths)),
            );
            const byPath = new Map(rows.map((row) => [row.path, row]));
            await tx.insert(projectCommitChanges).values(changedPaths.map((path) => {
              const entry = byPath.get(path);
              return entry
                ? { commitId, path, kind: entry.kind, content: entry.content, assetKey: entry.assetKey, deleted: false }
                : { commitId, path, kind: null, content: null, assetKey: null, deleted: true };
            }));
          }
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
      if ("error" in saved) return c.json(saved, 413);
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
    const commits = await getDb().select().from(projectCommits).innerJoin(projects, eq(projectCommits.projectId, projects.id))
      .where(and(eq(projectCommits.projectId, id), eq(projects.ownerId, c.var.user.id))).orderBy(projectCommits.createdAt);
    const targetIndex = commits.findIndex(({ project_commits: row }) => row.id === commitId);
    if (targetIndex < 0) return c.json({ error: "找不到云端提交。" }, 404);
    const target = commits[targetIndex];
    if (!target) return c.json({ error: "找不到云端提交。" }, 404);
    const history = commits.slice(0, targetIndex + 1);
    const changes = await getDb().select().from(projectCommitChanges).where(
      inArray(projectCommitChanges.commitId, history.map(({ project_commits: row }) => row.id)),
    );
    const files = new Map<string, typeof projectFiles.$inferSelect>();
    for (const { project_commits: commit } of history) {
      if (commit.fullSnapshot) files.clear();
      for (const change of changes.filter((item) => item.commitId === commit.id)) {
        if (change.deleted) files.delete(change.path);
        else files.set(change.path, {
          projectId: id,
          path: change.path,
          kind: change.kind as "text" | "binary",
          content: change.content,
          assetKey: change.assetKey,
        });
      }
    }
    return c.json({
      projectName: target.project_commits.projectName,
      namespace: target.project_commits.namespace,
      selectedPath: target.project_commits.selectedPath,
      snapshot: await hydrateSnapshot([...files.values()]),
      revision: target.projects.revision,
      commitId,
      message: target.project_commits.message,
      createdAt: target.project_commits.createdAt.getTime(),
    });
  });
  return api;
}
