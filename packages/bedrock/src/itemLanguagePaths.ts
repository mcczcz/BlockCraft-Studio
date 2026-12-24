import type { VirtualFileSystem } from "./vfs.js";

const defaults = { zh: "RP/texts/zh_CN.lang", en: "RP/texts/en_US.lang" };

// Reading must still work in a project with conflicting names. Never guess when writing.
export function itemLanguagePaths(vfs: VirtualFileSystem, mode: "read" | "write") {
  if (mode === "read" && vfs.has(defaults.zh) && vfs.has(defaults.en)) return defaults;
  const found: Partial<typeof defaults> = {};
  for (const path of vfs.listFiles()) {
    const lower = path.toLowerCase();
    const locale = lower === "rp/texts/zh_cn.lang" ? "zh" : lower === "rp/texts/en_us.lang" ? "en" : undefined;
    if (!locale) continue;
    const previous = found[locale];
    if (previous && mode === "write") {
      throw new Error(`语言文件 ${previous} 和 ${path} 仅大小写不同，请先合并。`);
    }
    if (!previous || path === defaults[locale]) found[locale] = path;
  }
  return { ...defaults, ...found };
}
