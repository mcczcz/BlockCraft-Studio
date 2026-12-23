import { randomUUID } from "node:crypto";
import type { VfsPatch, VfsSnapshot } from "@mc-studio/bedrock";
import { and, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import type { getDb } from "../db/index.js";
import { projectCommitChanges, projectCommits, projectFiles } from "../db/schema.js";
import { logFailure } from "../logging.js";
import { assetStorage } from "./local.js";

type Transaction = Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0];
type FileRow = typeof projectFiles.$inferSelect;
type Metadata = { name: string; namespace: string; selectedPath: string | null };

export function metadataBytes({ name, namespace, selectedPath }: Metadata) {
  return Buffer.byteLength(name) + Buffer.byteLength(namespace) + Buffer.byteLength(selectedPath ?? "");
}

// No paths means a one-time size backfill.
export async function storedFileUsage(tx: Transaction, projectId: string, paths?: string[]) {
  let recordBytes = 0;
  const assets = new Map<string, number>();
  const rows = await tx
    .select({
      path: projectFiles.path,
      textBytes: sql<number | null>`octet_length(${projectFiles.content})`,
      assetKey: projectFiles.assetKey,
    })
    .from(projectFiles)
    .where(
      and(
        eq(projectFiles.projectId, projectId),
        paths ? inArray(projectFiles.path, paths) : undefined,
      ),
    );
  for (const { path, textBytes, assetKey } of rows) {
    recordBytes += Buffer.byteLength(path);
    if (assetKey !== null) {
      if (!assets.has(assetKey)) assets.set(assetKey, await assetStorage.size(assetKey));
    } else if (textBytes !== null) recordBytes += textBytes;
    else throw new Error("云端文件索引损坏。");
  }
  let bytes = recordBytes;
  for (const size of assets.values()) bytes += size;
  return { bytes, recordBytes, assets };
}

export function patchBytes(patch: VfsPatch) {
  let recordBytes = 0;
  let binaryBytes = 0;
  for (const [path, file] of Object.entries(patch.files)) {
    if (!file) continue;
    recordBytes += Buffer.byteLength(path);
    if (file.kind === "text") recordBytes += Buffer.byteLength(file.content);
    else binaryBytes += Buffer.byteLength(file.base64, "base64");
  }
  return { bytes: recordBytes + binaryBytes, recordBytes };
}

// A commit copies paths and text, but references the live files' existing asset keys.
export async function currentRecordBytes(tx: Transaction, projectId: string) {
  const [row] = await tx.select({
    bytes: sql`sum(octet_length(${projectFiles.path}) + coalesce(octet_length(${projectFiles.content}), 0))`,
  }).from(projectFiles).where(eq(projectFiles.projectId, projectId));
  return Number(row?.bytes ?? 0);
}

// When a live asset is replaced, transfer its cost to history if any version still uses it.
export async function retainedBytes(tx: Transaction, assets: Map<string, number>) {
  if (!assets.size) return 0;
  const keys = await tx.selectDistinct({ key: projectCommitChanges.assetKey })
    .from(projectCommitChanges)
    .where(inArray(projectCommitChanges.assetKey, [...assets.keys()]));
  let bytes = 0;
  for (const { key } of keys) if (key) bytes += assets.get(key) ?? 0;
  return bytes;
}

// Only backfill and version removal need to recalculate the full history.
export async function storedHistoryBytes(tx: Transaction, projectId: string) {
  const project = eq(projectCommits.projectId, projectId);
  const link = eq(projectCommitChanges.commitId, projectCommits.id);
  const commits = await tx.select({
    name: projectCommits.projectName,
    namespace: projectCommits.namespace,
    selectedPath: projectCommits.selectedPath,
    message: projectCommits.message,
  }).from(projectCommits).where(project);
  if (!commits.length) return 0;
  const [rows] = await tx.select({
    bytes: sql`sum(octet_length(${projectCommitChanges.path}) + coalesce(octet_length(${projectCommitChanges.content}), 0))`,
  }).from(projectCommitChanges).innerJoin(projectCommits, link).where(project);
  let bytes = Number(rows?.bytes ?? 0);
  for (const commit of commits) bytes += metadataBytes(commit) + Buffer.byteLength(commit.message);
  const assets = await tx.selectDistinct({ key: projectCommitChanges.assetKey })
    .from(projectCommitChanges)
    .innerJoin(projectCommits, link)
    .leftJoin(projectFiles, eq(projectFiles.assetKey, projectCommitChanges.assetKey))
    .where(and(project, isNotNull(projectCommitChanges.assetKey), isNull(projectFiles.assetKey)));
  for (const { key } of assets) if (key) bytes += await assetStorage.size(key);
  return bytes;
}

// Bound the number of SQL parameters for large imports and directory changes.
export function* fileBatches(patch: VfsPatch) {
  const paths = Object.keys(patch.files);
  for (let i = 0; i < paths.length; i += 1000) yield paths.slice(i, i + 1000);
}

export async function persistPatch(
  tx: Transaction,
  ownerId: string,
  projectId: string,
  patch: VfsPatch,
  newKeys: string[],
) {
  for (const paths of fileBatches(patch)) {
    const removed: string[] = [];
    const rows: FileRow[] = [];
    for (const path of paths) {
      const entry = patch.files[path];
      if (!entry) {
        removed.push(path);
      } else if (entry.kind === "text") {
        rows.push({ projectId, path, kind: entry.kind, content: entry.content, assetKey: null });
      } else {
        const assetKey = `users/${ownerId}/projects/${projectId}/${randomUUID()}`;
        newKeys.push(assetKey);
        await assetStorage.put(assetKey, Buffer.from(entry.base64, "base64"));
        rows.push({ projectId, path, kind: entry.kind, content: null, assetKey });
      }
    }
    if (removed.length) {
      await tx.delete(projectFiles).where(
        and(eq(projectFiles.projectId, projectId), inArray(projectFiles.path, removed)),
      );
    }
    if (rows.length) {
      await tx.insert(projectFiles).values(rows).onConflictDoUpdate({
        target: [projectFiles.projectId, projectFiles.path],
        set: {
          kind: sql`excluded.kind`,
          content: sql`excluded.content`,
          assetKey: sql`excluded.asset_key`,
        },
      });
    }
  }
}

export async function hydrateSnapshot(rows: FileRow[]): Promise<VfsSnapshot> {
  const files: VfsSnapshot["files"] = Object.create(null);
  for (const { path, kind, content, assetKey } of rows) {
    if (kind === "text" && content !== null) files[path] = { kind, content };
    else if (kind === "binary" && assetKey) {
      const data = await assetStorage.get(assetKey);
      if (!data) throw new Error("云端素材缺失。");
      files[path] = { kind, base64: Buffer.from(data).toString("base64") };
    } else throw new Error("云端文件索引损坏。");
  }
  return { version: 1, files };
}

// Saves always allocate fresh keys. Once the patch commits, only existing file or
// version references can keep a replaced key alive.
export async function cleanReplacedAssets(db: ReturnType<typeof getDb>, keys: string[]) {
  // The transaction is already committed. A failed reference check must keep the files.
  await collectUnusedAssets(db, keys).catch((error) => {
    logFailure("旧素材引用检查失败，已保留未确认的素材。", error);
  });
}

async function collectUnusedAssets(db: ReturnType<typeof getDb>, keys: string[]) {
  const candidates = [...new Set(keys)];
  for (let i = 0; i < candidates.length; i += 1000) {
    const batch = candidates.slice(i, i + 1000);
    const references = await db
      .select({ key: projectFiles.assetKey })
      .from(projectFiles)
      .where(inArray(projectFiles.assetKey, batch))
      .union(
        db.select({ key: projectCommitChanges.assetKey })
          .from(projectCommitChanges)
          .where(inArray(projectCommitChanges.assetKey, batch)),
      );
    const retained = new Set(references.map((row) => row.key));
    await cleanAssets(batch.filter((key) => !retained.has(key)));
  }
}

export async function cleanAssets(keys: string[]) {
  for (const key of keys) {
    await assetStorage.delete(key).catch(() => console.warn("云端旧素材清理失败。"));
  }
}
