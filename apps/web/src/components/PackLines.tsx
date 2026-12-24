import { useState } from "react";
import { useProjectStore } from "../store/projectStore.js";
import { RowActions } from "./DefinitionControls.js";
import { parseLang, validKey } from "./languages.js";

export function PackLines({ path, source }: { path: string; source: string }) {
  const update = useProjectStore((s) => s.updateTextFile);
  const [query, setQuery] = useState("");
  const [key, setKey] = useState("");
  const [text, setText] = useState("");
  const [limit, setLimit] = useState(60);
  const newline = source.includes("\r\n") ? "\r\n" : "\n";
  const lang = /\.lang$/i.test(path);
  const entries = lang ? parseLang(source) : undefined;
  const commands = source.replace(/\r?\n$/, "").split(/\r?\n/);
  function save(lines: string[]) {
    if (lines.length === 0) {
      update(path, "");
      return;
    }
    update(
      path,
      lines.join(newline) + (source.endsWith("\n") || lines.at(-1) === "" ? newline : ""),
    );
  }
  const rows = entries ? [...entries.entries.keys()] : commands;
  const shown = rows
    .map((name, i) => ({ name, i }))
    .filter(({ name }) =>
      (name + " " + (entries?.entries.get(name)?.value ?? ""))
        .toLowerCase()
        .includes(query.toLowerCase()),
    );
  return (
    <div className="page max-w-5xl space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="font-medium">{lang ? "语言键与译文" : "函数执行顺序"}</h2>
        <span className="chip">{shown.length} 项</span>
        <input
          type="search"
          className="control ml-auto"
          placeholder={lang ? "搜索语言键或译文" : "搜索命令"}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      {entries ? (
        <form
          className="flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!validKey(key) || entries.entries.has(key) || text.includes("##")) return;
            update(path, entries.patch(new Map([[key, text]])));
            setKey("");
            setText("");
            setQuery("");
          }}
        >
          <input
            placeholder="新语言键"
            className="control"
            value={key}
            onChange={(e) => setKey(e.target.value)}
          />
          <input
            placeholder="译文"
            className="control flex-1"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <button
            type="submit"
            className="action primary"
            disabled={!validKey(key) || entries.entries.has(key) || text.includes("##")}
          >
            添加译文
          </button>
        </form>
      ) : (
        <p className="text-xs text-zinc-400">每行执行一条命令，无需前导 /。用 # 写注释。</p>
      )}
      {shown.slice(0, limit).map(({ name, i }) => {
        const entry = entries?.entries.get(name);
        if (entries && entry)
          return (
            <div key={name} className="flex flex-wrap items-center gap-2">
              <code className="w-52 break-all text-xs">{name}</code>
              <input
                className="control flex-1"
                aria-label={name}
                value={entry.value}
                disabled={entries.duplicates.has(name)}
                onChange={(e) => {
                  if (!e.target.value.includes("##"))
                    update(path, entries.patch(new Map([[name, e.target.value]])));
                }}
              />
              {entries.duplicates.has(name) ? (
                <span className="text-amber-300">源文件存在重名键</span>
              ) : (
                <button
                  type="button"
                  className="action danger"
                  onClick={() =>
                    update(
                      path,
                      source
                        .split(/(?<=\n)/)
                        .filter((_, j) => j !== entry.index)
                        .join(""),
                    )
                  }
                >
                  移除
                </button>
              )}
            </div>
          );
        return (
          <div key={i} className="flex flex-wrap items-center gap-2">
            <span className="chip">{i + 1}</span>
            <input
              className="control min-w-48 flex-1 font-mono"
              aria-label={"第" + (i + 1) + "行"}
              value={name}
              onChange={(e) => save(commands.map((line, j) => (i === j ? e.target.value : line)))}
            />
            <RowActions items={commands} index={i} label="命令" change={save} />
          </div>
        );
      })}
      {shown.length > limit && (
        <button type="button" className="action" onClick={() => setLimit(limit + 60)}>
          显示更多
        </button>
      )}
      {!lang && (
        <div className="flex flex-wrap gap-2">
          {["", "# ", "function ", "execute as @s run ", "say "].map((command) => (
            <button
              key={command}
              type="button"
              className="action ghost-outline"
              onClick={() => {
                setLimit(commands.length + 1);
                setQuery("");
                save(source ? [...commands, command] : [command]);
              }}
            >
              ＋ {command || "空行"}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
