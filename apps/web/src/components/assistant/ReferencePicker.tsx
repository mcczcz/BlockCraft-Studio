import { Check, Paperclip, Search, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Assistant } from "./useAssistant.js";

export function ReferencePicker({ assistant: a }: { assistant: Assistant }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const paths = useMemo(() => {
    if (!open) return [];
    const list = Object.keys(a.files).sort();
    const current = a.selectedPath;
    if (current && a.files[current]) return [current, ...list.filter((p) => p !== current)];
    return list;
  }, [open, a.files, a.selectedPath]);
  const matches = useMemo(() => {
    const term = query.trim().toLowerCase();
    return term ? paths.filter((p) => p.toLowerCase().includes(term)) : paths;
  }, [paths, query]);
  function toggle(path: string) {
    a.setReferences((prev) => prev.includes(path) ? prev.filter((p) => p !== path) : [...prev, path]);
  }
  function close() {
    setOpen(false);
    setQuery("");
  }
  useEffect(() => {
    if (!open) return;
    function handleOutside(event: PointerEvent | FocusEvent) {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) close();
    }
    document.addEventListener("pointerdown", handleOutside, true);
    document.addEventListener("focusin", handleOutside, true);
    return () => {
      document.removeEventListener("pointerdown", handleOutside, true);
      document.removeEventListener("focusin", handleOutside, true);
    };
  }, [open]);
  return (
    <div
      ref={rootRef}
      className="relative space-y-1"
      onKeyDown={(event) => {
        if (open && event.key === "Escape") {
          event.preventDefault();
          close();
        }
      }}
    >
      {open && (
        <div className="absolute inset-x-0 bottom-full z-10 mb-1 flex max-h-[40dvh] flex-col rounded-xl border border-ink/10 bg-zinc-900 p-2 shadow-xl">
          <div className="flex shrink-0 items-center gap-2 px-1">
            <Search size={14} className="text-zinc-400" />
            <input
              autoFocus
              type="search"
              aria-label="搜索参考文件"
              placeholder="搜索文件名或路径…"
              className="control flex-1 text-xs"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            <button type="button" className="action px-2 text-xs" onClick={close}>
              完成
            </button>
          </div>
          <div className="mt-1 min-h-0 overflow-y-auto">
            {matches.slice(0, 60).map((path) => {
              const selected = a.references.includes(path);
              return (
                <button
                  type="button"
                  key={path}
                  aria-pressed={selected}
                  className="action w-full justify-start px-2 py-2 text-left whitespace-normal"
                  onClick={() => toggle(path)}
                >
                  {selected && <Check size={14} className="shrink-0" />}
                  <code className="break-all text-xs">{path}</code>
                  {path === a.selectedPath && <span className="chip ml-auto shrink-0">当前</span>}
                </button>
              );
            })}
            <p className="p-2 text-xs text-zinc-400">
              {!matches.length ? "未找到文件。" : matches.length > 60 ? "仅显示前 60 项，请缩小搜索范围。" : "可多选。"}
              参考文件用于标明重点，发送时仍会提交项目快照。
            </p>
          </div>
        </div>
      )}
      <div className="flex items-center gap-2 text-xs text-zinc-400">
        <button
          type="button"
          disabled={a.busy}
          aria-expanded={open}
          className="action min-h-8 px-1 text-xs"
          onClick={() => open ? close() : setOpen(true)}
        >
          <Paperclip size={14} />参考文件
        </button>
        <code className="ml-auto truncate" title={a.selectedPath ?? a.namespace}>
          {a.selectedPath ?? a.namespace}
        </code>
      </div>
      {!!a.references.length && (
        <div className="flex max-h-24 flex-wrap gap-1 overflow-y-auto">
          {a.references.map((path) => (
            <button
              type="button"
              key={path}
              disabled={a.busy}
              title={path}
              aria-label={`移除参考文件 ${path}`}
              className={`chip min-w-0 max-w-full gap-1 ${!a.files[path] ? "text-red-300" : ""}`}
              onClick={() => toggle(path)}
            >
              <span className="truncate">{path.split("/").pop()}</span>
              <X size={12} className="shrink-0" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
