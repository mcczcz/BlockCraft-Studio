import { type VfsSnapshot } from "@mc-studio/bedrock";
import { randomUUID } from "node:crypto";
import { assetStorage } from "./local.js";

type StoredBinary = { kind: "binary"; key: string };
type StoredText = { kind: "text"; content: string };
export type StoredSnapshot = { version: 1; files: Record<string, StoredText | StoredBinary> };

export async function projectBytes(
  name: string,
  namespace: string,
  selectedPath: string | null,
  snapshot: VfsSnapshot | StoredSnapshot,
) {
  let size =
    Buffer.byteLength(name) + Buffer.byteLength(namespace) + Buffer.byteLength(selectedPath ?? "");
  for (const [path, file] of Object.entries(snapshot.files)) {
    size += Buffer.byteLength(path);
    if (file.kind === "text") size += Buffer.byteLength(file.content);
    else if ("base64" in file) size += Buffer.byteLength(file.base64, "base64");
    else size += await assetStorage.size(file.key);
  }
  return size;
}

export async function persistSnapshot(
  ownerId: string,
  projectId: string,
  snapshot: VfsSnapshot,
  previous: StoredSnapshot | undefined,
  newKeys: string[],
): Promise<StoredSnapshot> {
  const files: StoredSnapshot["files"] = {};
  for (const [filePath, entry] of Object.entries(snapshot.files)) {
    if (entry.kind === "text") files[filePath] = entry;
    else {
      const old = previous?.files[filePath];
      const bytes = Buffer.from(entry.base64, "base64");
      if (old?.kind === "binary") {
        const stored = await assetStorage.get(old.key);
        if (stored && bytes.equals(stored)) {
          files[filePath] = old;
          continue;
        }
      }
      const key = "users/" + ownerId + "/projects/" + projectId + "/" + randomUUID();
      newKeys.push(key);
      await assetStorage.put(key, bytes);
      files[filePath] = { kind: "binary", key };
    }
  }
  return { version: 1, files };
}

export async function hydrateSnapshot(snapshot: StoredSnapshot): Promise<VfsSnapshot> {
  const files: VfsSnapshot["files"] = {};
  for (const [filePath, entry] of Object.entries(snapshot.files)) {
    if (entry.kind === "text") files[filePath] = entry;
    else {
      const data = await assetStorage.get(entry.key);
      if (!data) throw new Error("云端素材缺失。");
      files[filePath] = { kind: "binary", base64: Buffer.from(data).toString("base64") };
    }
  }
  return { version: 1, files };
}

export async function cleanAssets(keys: string[]) {
  for (const key of keys) {
    await assetStorage.delete(key).catch(() => console.warn("云端旧素材清理失败。"));
  }
}
