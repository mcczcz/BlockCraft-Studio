import { useState } from "react";
import { type Row } from "./blockLoot.js";

export function AddName({
  label,
  entries,
  add,
  placeholder,
  namespaced = false,
}: {
  label: string;
  entries: Row;
  add: (key: string) => void;
  placeholder: string;
  namespaced?: boolean;
}) {
  const [text, setText] = useState("");
  const name = text.trim();
  const error = Object.hasOwn(entries, name)
    ? "名称已存在"
    : name && namespaced && !/^[a-z0-9_.-]+:[a-z0-9_.-]+$/.test(name)
      ? "请填写命名空间:名称"
      : "";
  return (
    <form
      className="space-y-1"
      onSubmit={(e) => {
        e.preventDefault();
        if (name && !error) {
          add(name);
          setText("");
        }
      }}
    >
      <div className="flex gap-2">
        <input
          className="control min-w-0 flex-1"
          aria-label={label + "名称"}
          placeholder={placeholder}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <button type="submit" disabled={!name || !!error} className="action ghost-outline">
          ＋ {label}
        </button>
      </div>
      {error && <p className="text-xs text-amber-300">{error}</p>}
    </form>
  );
}

export function without(row: Row, key: string) {
  const next = { ...row };
  delete next[key];
  return next;
}

export function RowActions<T>({
  items,
  index,
  change,
  label,
}: {
  items: T[];
  index: number;
  change: (next: T[]) => void;
  label: string;
}) {
  function move(to: number) {
    const next = items.slice();
    next.splice(to, 0, ...next.splice(index, 1));
    change(next);
  }
  return (
    <div className="flex gap-1">
      <button
        type="button"
        aria-label={"上移" + label}
        className="action px-2"
        disabled={!index}
        onClick={() => move(index - 1)}
      >
        ↑
      </button>
      <button
        type="button"
        aria-label={"下移" + label}
        className="action px-2"
        disabled={index === items.length - 1}
        onClick={() => move(index + 1)}
      >
        ↓
      </button>
      <button
        type="button"
        className="action danger px-2"
        aria-label={"移除" + label}
        onClick={() => change(items.filter((_, i) => i !== index))}
      >
        移除
      </button>
    </div>
  );
}

export function ValuesField({
  values,
  change,
  integer = false,
  limit = 16,
}: {
  values: (string | number)[];
  change: (values: (string | number)[]) => void;
  integer?: boolean;
  limit?: number;
}) {
  const [error, setError] = useState("");
  const text = values.join(", ");
  return (
    <label className="grid gap-1 text-xs">
      取值（逗号分隔）
      <input
        className="control"
        key={text}
        defaultValue={text}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
        onBlur={(e) => {
          const parts = e.target.value
            .split(/[,，]/)
            .map((x) => x.trim())
            .filter(Boolean);
          const next = integer ? parts.map(Number) : parts;
          if (
            !next.length ||
            next.length > limit ||
            new Set<string | number>(next).size !== next.length ||
            (integer && !next.every(Number.isInteger))
          ) {
            setError(
              "需要 1–" + limit + " 个不重复的" + (integer ? "整数" : "值") + "，修改未保存。",
            );
            return;
          }
          setError("");
          if (e.target.value !== text) change(next);
        }}
      />
      {error && <span className="text-amber-300">{error}</span>}
    </label>
  );
}
