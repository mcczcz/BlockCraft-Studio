import { FileText } from "lucide-react";
import { useMemo } from "react";
import { useProjectStore } from "../store/projectStore.js";

const limit = 200;
export function findMatches(
  paths: string[],
  files: ReturnType<typeof useProjectStore.getState>["snapshot"]["files"],
  query: string,
  max = limit,
) {
  const matches = [];
  const pattern = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
  for (const path of paths) {
    const file = files[path];
    if (file?.kind !== "text") continue;
    const text = file.content;
    let line = 1;
    let cursor = 0;
    for (const match of text.matchAll(pattern)) {
      const start = match.index;
      const end = start + query.length;
      for (; cursor < start; cursor++) if (text[cursor] === "\n") line++;
      matches.push({
        path,
        start,
        end,
        line,
        before: text
          .slice(Math.max(0, start - 12), start)
          .split("\n")
          .pop(),
        hit: text.slice(start, end),
        after: text.slice(end, end + 60).split("\n")[0],
      });
      if (matches.length > max) return matches;
    }
  }
  return matches;
}

export function FileSearchResults({
  paths,
  query,
  onSelect,
}: {
  paths: string[];
  query: string;
  onSelect: (path: string, range: { start: number; end: number }) => void;
}) {
  const files = useProjectStore((s) => s.snapshot.files);
  const matches = useMemo(() => findMatches(paths, files, query), [paths, files, query]);
  return (
    <div className="min-h-0 flex-1 overflow-auto px-2 pb-4 text-xs">
      <p className="px-2 py-2 text-zinc-400">
        {matches.length > limit
          ? "仅显示前 200 处匹配，请缩小搜索范围"
          : matches.length
            ? matches.length + " 处匹配"
            : "未找到匹配的文本"}
      </p>
      {matches.slice(0, limit).map(({ path, start, end, line, before, hit, after }, index) => (
        <div key={path + ":" + start}>
          {matches[index - 1]?.path !== path && (
            <div className="mt-1 flex items-center gap-1.5 rounded bg-ink/5 px-2 py-1.5 text-zinc-300">
              <FileText size={14} className="shrink-0 text-sky-300" />
              <span className="break-all">{path}</span>
            </div>
          )}
          <button
            type="button"
            title={before + hit + after}
            onClick={() => onSelect(path, { start, end })}
            className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left font-mono text-zinc-300 hover:bg-ink/7"
          >
            <span className="shrink-0 text-zinc-400">{line}</span>
            <span className="truncate">
              {before}
              <mark className="rounded-sm bg-amber-400/25 text-amber-200">{hit}</mark>
              {after}
            </span>
          </button>
        </div>
      ))}
    </div>
  );
}
