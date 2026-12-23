import { Plus, X } from "lucide-react";
import { useState } from "react";
import type { Row } from "./blockLoot.js";
import { catalog } from "./featureCatalog.js";
import { Panel } from "./Panel.js";

type Props = { type: string; value: Row; change: (next: Row) => void };

export function FeatureOptions({ type, value, change }: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const options = catalog[type];
  if (!options) return null;
  const available = Object.entries(options).filter(([key]) => !Object.hasOwn(value, key));
  const results = available.filter(([key, entry]) =>
    [key, entry.label, entry.note, entry.group]
      .join(" ")
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  return (
    <>
      <button
        className="action ghost-outline text-xs"
        type="button"
        disabled={!available.length}
        onClick={() => {
          setQuery("");
          setOpen(true);
        }}
      >
        <Plus size={15} />
        {available.length ? "添加组件" : "组件已全部添加"}
      </button>
      {open && (
        <Panel title={"添加组件 · " + type} layout="picker" onClose={() => setOpen(false)}>
          <div className="sticky top-0 bg-zinc-900 p-4">
            <input
              className="control w-full"
              type="search"
              aria-label="搜索地物组件"
              placeholder="搜索中文名称、字段名或用途"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <div className="grid gap-2 px-4 pb-4 sm:grid-cols-2">
            {results.map(([key, entry]) => {
              const old =
                entry.group && Object.keys(value).find((k) => options[k]?.group === entry.group);
              const replaced = old && options[old]?.label;
              return (
                <button
                  key={key}
                  className="min-w-0 space-y-1 rounded-xl border border-ink/10 p-3 text-left hover:border-emerald-400/50"
                  type="button"
                  onClick={() => {
                    const next = { ...value };
                    if (old) {
                      if (
                        !window.confirm(
                          "用「" +
                            entry.label +
                            "」替换「" +
                            replaced +
                            "」？原组件中的配置也会被替换。",
                        )
                      )
                        return;
                      delete next[old];
                    }
                    change({ ...next, [key]: entry.initial });
                    setOpen(false);
                  }}
                >
                  <span className="font-medium">{entry.label}</span>
                  <code className="block break-all text-xs text-emerald-300">{key}</code>
                  <span className="block text-xs text-zinc-400">{entry.note}</span>
                  {replaced && <span className="block text-xs text-amber-300">替换{replaced}</span>}
                </button>
              );
            })}
            {!results.length && <p className="text-sm text-zinc-400">没有匹配的可添加组件。</p>}
          </div>
        </Panel>
      )}
    </>
  );
}

export function RemoveOption({ type, name, value, change }: Props & { name: string }) {
  const option = catalog[type]?.[name];
  if (!option || !Object.hasOwn(value, name)) return null;
  return (
    <button
      type="button"
      className="action danger px-2 text-xs"
      title={"移除" + option.label}
      aria-label={"移除" + option.label}
      onClick={() => {
        if (
          typeof value[name] === "object" &&
          !window.confirm("移除「" + option.label + "」及其配置？")
        )
          return;
        const next = { ...value };
        delete next[name];
        change(next);
      }}
    >
      <X size={14} />
    </button>
  );
}
