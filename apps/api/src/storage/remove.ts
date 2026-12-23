import { and, eq, isNotNull } from "drizzle-orm";
import { getDb } from "../db/index.js";
import { projectCommitChanges, projectCommits, projectFiles, projects, users } from "../db/schema.js";
import { cleanReplacedAssets, storedHistoryBytes } from "./snapshot.js";

type Removal = { revision: string } | { commitId: string };

export async function removeCloudData(ownerId: string, projectId: string, target: Removal) {
  const db = getDb();
  const result = await db.transaction(async (tx) => {
    // Use the same lock order as saving, without requiring a quota backfill to delete data.
    await tx.select({ id: users.id }).from(users).where(eq(users.id, ownerId)).for("update");
    const owned = and(eq(projects.id, projectId), eq(projects.ownerId, ownerId));
    const [project] = await tx.select().from(projects).where(owned).for("update");
    if (!project) return { error: "找不到云端项目。", status: 404 } as const;
    const inProject = eq(projectCommits.projectId, projectId);
    const commitId = "commitId" in target ? target.commitId : undefined;
    if ("revision" in target && target.revision !== project.revision) {
      return { error: "云端项目已有更新，请刷新并确认最新内容后再删除。", status: 409 } as const;
    }
    const historyKeys = await tx.selectDistinct({ key: projectCommitChanges.assetKey })
      .from(projectCommitChanges)
      .innerJoin(projectCommits, eq(projectCommits.id, projectCommitChanges.commitId))
      .where(and(inProject, isNotNull(projectCommitChanges.assetKey),
        commitId ? eq(projectCommits.id, commitId) : undefined));
    const keys = historyKeys.flatMap(({ key }) => key ? [key] : []);
    if ("revision" in target) {
      const live = await tx.select({ key: projectFiles.assetKey }).from(projectFiles)
        .where(and(eq(projectFiles.projectId, projectId), isNotNull(projectFiles.assetKey)));
      for (const { key } of live) if (key) keys.push(key);
      // Files, commits and their changes are removed by the existing cascading foreign keys.
      await tx.delete(projects).where(owned);
      return { keys };
    }

    const selected = and(inProject, eq(projectCommits.id, target.commitId));
    const [commit] = await tx.select().from(projectCommits).where(selected);
    if (!commit) return { error: "找不到该云端版本。", status: 404 } as const;
    const children = and(inProject, eq(projectCommits.parentId, target.commitId));
    const [dependent] = await tx.select({ id: projectCommits.id }).from(projectCommits)
      .where(and(children, eq(projectCommits.fullSnapshot, false))).limit(1);
    if (dependent) return { error: "其他增量版本依赖此版本，无法删除。", status: 409 } as const;
    await tx.update(projectCommits).set({ parentId: commit.parentId }).where(children);
    await tx.delete(projectCommits).where(selected);
    await tx.update(projects).set({
      currentCommitId: project.currentCommitId === commitId ? commit.parentId : project.currentCommitId,
      historyBytes: await storedHistoryBytes(tx, projectId),
    }).where(owned);
    return { keys };
  });
  if ("error" in result) return result;
  await cleanReplacedAssets(db, result.keys);
  return null;
}
