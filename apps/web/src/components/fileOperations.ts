import { base64ToBytes, bytesToBase64, type VfsEntry, type VfsSnapshot } from "@mc-studio/bedrock";

export const baseName = (path: string) => path.slice(path.lastIndexOf("/") + 1);
export const parentPath = (path: string) => path.slice(0, Math.max(0, path.lastIndexOf("/")));
export const within = (path: string, root: string) => path === root || path.startsWith(root + "/");
export const locked = (path: string) => /^(BP|RP)(\/manifest\.json)?$/i.test(path);

export function folderPaths(paths: string[], extra: string[]) {
  const folders = new Set(extra);
  for (const path of [...paths, ...extra]) {
    for (let dir = parentPath(path); dir && !folders.has(dir); dir = parentPath(dir)) {
      folders.add(dir);
    }
  }
  return [...folders].sort();
}

export type FileAction = "file" | "folder" | "rename" | "move" | "copy" | "delete" | "import";
export interface FileRequest {
  action: FileAction;
  path: string;
  destination?: string;
  uploads?: File[];
}

export function copyName(name: string, folder: boolean) {
  const dot = folder ? -1 : name.lastIndexOf(".");
  return dot > 0 ? name.slice(0, dot) + "_copy" + name.slice(dot) : name + "_copy";
}

export async function readUpload(file: File): Promise<VfsEntry> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (
    /\.(json|jsonc|lang|txt|mcfunction|js|ts|molang|md|glsl|material|xml|ya?ml)$/i.test(file.name)
  ) {
    return { kind: "text", content: new TextDecoder("utf-8", { fatal: true }).decode(bytes) };
  }
  return { kind: "binary", base64: bytesToBase64(bytes) };
}

export function downloadFile(path: string, entry: VfsEntry) {
  const data = entry.kind === "text" ? entry.content : new Uint8Array(base64ToBytes(entry.base64));
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([data], { type: "application/octet-stream" }));
  link.download = baseName(path);
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export function changeFiles(
  snapshot: VfsSnapshot,
  folders: string[],
  request: FileRequest,
  target: string,
  uploads: [string, VfsEntry][],
  resourcesOnly: boolean,
) {
  const { action, path } = request;
  const files = { ...snapshot.files };
  const dirs = new Set(folders);
  const editing = ["rename", "move", "delete", "copy"].includes(action);
  const removing = editing && action !== "copy";
  const folder = dirs.has(path);
  const affected = (p: string) => (folder ? within(p, path) : p === path);
  const remap = (p: string) => target + p.slice(path.length);
  if (editing && !folder && !Object.hasOwn(files, path)) throw new Error("原文件已不存在。");
  if (removing && locked(path)) throw new Error("请保留包目录和清单文件。");
  if (editing && action !== "delete" && folder && within(target, path)) {
    throw new Error("不能把文件夹放进自身。");
  }
  if (removing) {
    for (const p of Object.keys(files)) if (affected(p)) delete files[p];
    for (const dir of folders) if (affected(dir)) dirs.delete(dir);
  }

  function reserve(dest: string, isFolder = false) {
    if (!(resourcesOnly ? /^RP\// : /^(BP|RP)\//).test(dest)) {
      throw new Error(resourcesOnly ? "请选择 RP 下的目录。" : "请选择 BP 或 RP 下的目录。");
    }
    if (
      dest
        .split("/")
        .some(
          (part) =>
            !part ||
            part.trim() !== part ||
            /[<>:"\\|?*]|\.$/.test(part) ||
            [...part].some((c) => c.charCodeAt(0) < 32),
        )
    ) {
      throw new Error("名称不能为空，不能包含特殊字符、首尾空格或以点结尾。");
    }
    if (Object.hasOwn(files, dest) || dirs.has(dest))
      throw new Error("已存在同名文件或目录 " + dest);
    for (let dir = parentPath(dest); dir; dir = parentPath(dir)) {
      if (Object.hasOwn(files, dir)) throw new Error(dir + " 是文件，不能用作目录。");
      dirs.add(dir);
    }
    if (isFolder) dirs.add(dest);
  }

  let open: string | undefined;
  if (action === "import") {
    for (const [name, entry] of uploads) {
      const dest = target + "/" + name;
      reserve(dest);
      files[dest] = entry;
      open ??= dest;
    }
  } else if (action !== "delete") {
    reserve(target, action === "folder" || (editing && folder));
    if (action === "file") {
      if (/\.(png|jpe?g|tga|ogg|wav|fsb|mcstructure|bin|zip|mcpack|mcaddon)$/i.test(target)) {
        throw new Error("请使用导入添加二进制文件。");
      }
      files[target] = { kind: "text", content: /\.jsonc?$/i.test(target) ? "{}\n" : "" };
      open = target;
    } else if (editing) {
      for (const [p, entry] of Object.entries(snapshot.files)) {
        if (affected(p)) files[remap(p)] = entry;
      }
      if (folder) {
        for (const dir of folders) if (affected(dir)) dirs.add(remap(dir));
      } else open = target;
    }
  }
  function mapPath(p: string) {
    if (!removing || !affected(p)) return p;
    return action === "delete" ? null : remap(p);
  }
  return { snapshot: { ...snapshot, files }, folders: [...dirs], open, mapPath };
}
