import { ChevronDown, Trash2 } from "lucide-react";
import type { ReactNode } from "react";
import { isRow } from "./blockLoot.js";

// 把组件的当前取值压成一行，折叠时也能看出这个组件配了什么。
export function digest(value: unknown, labels: Record<string, string> = {}): string {
  if (typeof value === "boolean") return value ? "开" : "关";
  if (typeof value === "number") return String(value);
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value.map((item) => digest(item, labels)).join("、");
  if (isRow(value)) {
    const parts = Object.entries(value)
      .map(([key, item]) => {
        const text = digest(item, labels);
        return text ? `${labels[key] ?? key} ${text}` : "";
      })
      .filter(Boolean);
    return parts.join(" · ") || "已启用";
  }
  return "";
}

export function ComponentCard({
  id,
  label,
  summary,
  remove,
  removeLabel = "移除",
  defaultOpen = false,
  children,
}: {
  id: string;
  label: string;
  summary?: string;
  remove?: () => void;
  removeLabel?: string;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  return (
    <details
      data-component={id}
      data-outline={label}
      data-detail={summary?.slice(0, 48)}
      open={defaultOpen || undefined}
      className="group/component min-w-0 border-t border-ink/10"
    >
      <summary className="flex cursor-pointer list-none items-center gap-2 rounded-md px-2 py-2.5 hover:bg-ink/4">
        <ChevronDown
          size={15}
          className="shrink-0 text-zinc-400 transition-transform group-open/component:rotate-180"
        />
        <span className="min-w-0 flex-1">
          <span className="flex min-w-0 items-baseline gap-2">
            <span className="shrink-0 text-sm font-medium">{label}</span>
            <code className="truncate text-xs text-zinc-400">{id}</code>
          </span>
          {summary && (
            <span className="mt-0.5 block truncate text-xs text-zinc-400">{summary}</span>
          )}
        </span>
      </summary>
      <div className="space-y-2 border-l-2 border-emerald-400/25 py-1 pr-1 pl-3">
        {children}
        {remove && (
          <div className="flex justify-end border-t border-ink/8 pt-2">
            <button type="button" className="action danger text-xs" onClick={remove}>
              <Trash2 size={14} />
              {removeLabel}
            </button>
          </div>
        )}
      </div>
    </details>
  );
}
