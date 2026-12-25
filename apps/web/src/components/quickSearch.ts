import type { VfsSnapshot } from "@mc-studio/bedrock";
import { modules, type WorkspaceModule } from "../workspace.js";
import { findMatches } from "./FileSearchResults.js";
import type { ResourceDirectory } from "./resourceDirectory.js";

export const scopes = ["全部", "资源", "模块", "内容"] as const;
export type SearchScope = (typeof scopes)[number];

type Hit = {
  name: string;
  detail: string;
  badge: string;
  target:
    | { kind: "module"; id: WorkspaceModule["id"] }
    | { kind: "file"; path: string }
    | { kind: "text"; path: string; start: number; end: number }
    | { kind: "more" };
};

export function quickSearch(
  directory: ResourceDirectory,
  snapshot: VfsSnapshot,
  query: string,
  scope: SearchScope,
) {
  const filter = query.toLowerCase();
  const exact: Hit[] = [];
  const hits: Hit[] = [];
  const related: Hit[] = [];
  if (scope === "全部" || scope === "资源") {
    const direct = new Set<string>();
    const neighbors = new Map<string, string>();
    for (const file of directory.values()) {
      const title = file.title.toLowerCase();
      const byName = title.includes(filter);
      const alias = filter && file.aliases.find((name) => name.toLowerCase().includes(filter));
      if (!byName && !alias && !file.path.toLowerCase().includes(filter)) continue;
      direct.add(file.path);
      const best =
        filter &&
        (title === filter ||
          file.path.toLowerCase() === filter ||
          file.aliases.some((name) => name.toLowerCase() === filter));
      (best ? exact : hits).push({
        name: alias && !byName && alias !== file.path ? alias : file.title,
        detail: file.path,
        badge: "资源",
        target: { kind: "file", path: file.path },
      });
      if (filter && /^BP\/(items|blocks|entities|recipes)\//i.test(file.path)) {
        for (const [path, role] of file.uses) neighbors.set(path, role);
        for (const [path, role] of file.users) neighbors.set(path, role);
      }
    }
    for (const [path, role] of neighbors) {
      if (direct.has(path)) continue;
      related.push({
        name: directory.get(path)!.title,
        detail: path,
        badge: "关联 · " + role,
        target: { kind: "file", path },
      });
    }
  }
  if (scope === "模块" || (filter && scope === "全部")) {
    for (const m of modules) {
      if (!(m.label + " " + m.id).toLowerCase().includes(filter)) continue;
      const best = filter === m.label.toLowerCase() || filter === m.id;
      (best ? exact : hits).push({
        name: m.label,
        detail: m.pack === "bp" ? "行为包" : m.pack === "rp" ? "资源包" : "通用与工具",
        badge: "模块",
        target: { kind: "module", id: m.id },
      });
    }
  }
  hits.push(...related);
  if (query && (scope === "内容" || scope === "全部")) {
    const max = scope === "全部" ? 12 : 200;
    const matches = findMatches([...directory.keys()], snapshot.files, query, max);
    for (const { path, start, end, line, before, hit, after } of matches.slice(0, max)) {
      hits.push({
        name: (before + hit + after).trim(),
        detail: path,
        badge: "内容 · " + line + " 行",
        target: { kind: "text", path, start, end },
      });
    }
    if (matches.length > max)
      hits.push({
        name: scope === "全部" ? "查看更多文本匹配" : "已达 200 处，转到全项目搜索缩小范围",
        detail: "Ctrl+Shift+F",
        badge: "内容",
        target: { kind: "more" },
      });
  }
  return exact.concat(hits);
}
