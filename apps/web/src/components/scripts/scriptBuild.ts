import type { VfsSnapshot } from "@mc-studio/bedrock";
import { isScript, manifestPath, runtimePath, scriptInfo } from "./scriptProject.js";

export interface ScriptIssue {
  path: string;
  severity: "error" | "warning";
  message: string;
  line?: number;
  column?: number;
  range?: { start: number; end: number };
}

export interface ScriptBuild {
  issues: ScriptIssue[];
  entry: string;
  files: { path: string; imports: string[]; loaded: boolean }[];
  compiled: Record<string, string>;
  blocked: boolean;
}

export function hasScripts(snapshot: VfsSnapshot) {
  return Object.keys(snapshot.files).some(isScript) || !!scriptInfo(snapshot).mod;
}

export async function checkScripts(snapshot: VfsSnapshot, signal?: AbortSignal) {
  const files = Object.fromEntries(Object.entries(snapshot.files).filter(
    ([path]) => isScript(path) || path === manifestPath,
  ));
  const worker = new Worker(new URL("./script.worker.ts", import.meta.url), { type: "module" });
  try {
    return await new Promise<ScriptBuild>((resolve, reject) => {
      signal?.addEventListener("abort", () => reject(signal.reason), { once: true });
      worker.onerror = () => reject(new Error("无法加载脚本编译器，请重试。"));
      worker.onmessage = ({ data }: MessageEvent<ScriptBuild | { error: string }>) =>
        "error" in data ? reject(new Error(data.error)) : resolve(data);
      worker.postMessage({ version: 1, files });
    });
  } finally {
    worker.terminate();
  }
}

// Only the archive gets the generated JavaScript. Keep source files in project history.
export function scriptArchive(snapshot: VfsSnapshot, build: ScriptBuild): VfsSnapshot {
  if (build.blocked) throw new Error("请先处理脚本编译错误。");
  const files = { ...snapshot.files };
  for (const path of Object.keys(files)) {
    if (!isScript(path) || !/\.ts$/i.test(path)) continue;
    delete files[path];
    if (/\.d\.ts$/i.test(path)) continue;
    const content = build.compiled[path];
    if (content === undefined || files[runtimePath(path)]) throw new Error("无法生成 " + runtimePath(path));
    files[runtimePath(path)] = { kind: "text", content };
  }
  return { ...snapshot, files };
}
