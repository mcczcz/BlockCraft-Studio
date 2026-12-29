import type { VirtualFileSystem } from "@mc-studio/bedrock";
import { z } from "zod";

const manifestSchema = z.object({
  modules: z.array(
    z.object({
      type: z.string(),
      entry: z.string().optional(),
      language: z.string().optional(),
    }),
  ),
  dependencies: z
    .array(
      z.object({
        module_name: z.string().optional(),
        version: z.union([z.string(), z.array(z.number())]),
      }),
    )
    .default([]),
});

export const scriptPath = /^BP\/scripts\/.+\.[jt]s$/i;
export const scriptVersions = { "@minecraft/server": "2.12.0", "@minecraft/server-ui": "2.4.0" };

export function scriptContext(vfs: VirtualFileSystem) {
  const scripts = vfs.listFiles("BP/scripts/").filter((path) => scriptPath.test(path));
  const manifest = vfs.getEntry("BP/manifest.json");
  const summary = {
    count: scripts.length,
    files: scripts.slice(0, 24),
    declarationVersions: scriptVersions,
  };
  try {
    const doc = manifestSchema.parse(manifest?.kind === "text" && JSON.parse(manifest.content));
    const entries = doc.modules
      .filter((m) => m.type === "script")
      .map((m) => {
        const path = typeof m.entry === "string" ? "BP/" + m.entry : "";
        return { path, language: m.language, exists: scripts.includes(path) };
      });
    const dependencies = doc.dependencies.flatMap((d) =>
      d.module_name ? [{ module: d.module_name, version: d.version }] : [],
    );
    return { ...summary, entries, dependencies };
  } catch {
    return { ...summary, entries: [], dependencies: [], manifestError: "无法解析行为包清单或脚本依赖" };
  }
}
