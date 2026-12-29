import { Braces, Plus, Search } from "lucide-react";
import { useState } from "react";
import { useProjectStore } from "../../store/projectStore.js";
import { Panel } from "../Panel.js";
import { forms, scriptInfo } from "./scriptProject.js";
import { prepareSnippet, snippets } from "./snippets.js";

type Props = {
  source: string;
  insert: (header: string, code: string, append: boolean) => void;
};

export function SnippetPicker({ source, insert }: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [choice, setChoice] = useState(snippets[0]!);
  const ui = useProjectStore((s) => open && scriptInfo(s.snapshot).ui);
  const matches = snippets.filter((item) =>
    (item.title + item.detail + item.code).toLowerCase().includes(query.trim().toLowerCase()),
  );
  const current = matches.includes(choice) ? choice : matches[0];
  const { header, code } = prepareSnippet(source, current?.code ?? "");
  function add(append: boolean) {
    setOpen(false);
    insert(header, code, append);
  }
  return (
    <>
      <button
        type="button"
        className="action text-emerald-300"
        onClick={() => {
          setQuery("");
          setOpen(true);
        }}
      >
        <Braces size={16} /> 代码片段
      </button>
      {open && (
        <Panel title="SAPI 代码片段" layout="picker" onClose={() => setOpen(false)}>
          <div className="flex min-h-0 flex-1 flex-col gap-3 p-4">
            <label className="relative">
              <Search size={15} className="absolute top-3 left-3 text-zinc-400" />
              <input
                type="search"
                className="control w-full pl-9"
                aria-label="搜索代码片段"
                placeholder="搜索事件、用途或 API，例如 playerSpawn"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            {current ? (
              <div className="flex min-h-0 flex-1 flex-col gap-3 sm:flex-row">
                <div className="flex shrink-0 gap-1 overflow-auto sm:w-40 sm:flex-col">
                  {matches.map((item) => (
                    <button
                      key={item.title}
                      type="button"
                      className="action justify-start"
                      aria-pressed={item === current}
                      onClick={() => setChoice(item)}
                    >
                      {item.title}
                    </button>
                  ))}
                </div>
                <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3">
                  <p className="text-sm text-zinc-300">{current.detail}</p>
                  <pre className="min-h-24 flex-1 overflow-auto rounded-xl border border-ink/8 bg-zinc-950 p-3 font-mono text-[13px] leading-6 text-zinc-200">
                    <span className="text-emerald-300">{header}</span>
                    {code}
                  </pre>
                  {!ui && code.includes("ActionFormData") && (
                    <p className="text-sm text-amber-300">
                      请在「脚本 SAPI」中启用表单模块 {forms} 后再运行。
                    </p>
                  )}
                  <div className="flex flex-wrap justify-end gap-2">
                    <button type="button" className="action" onClick={() => add(true)}>
                      追加到末尾
                    </button>
                    <button type="button" className="action primary" onClick={() => add(false)}>
                      <Plus size={16} /> 插入到光标处
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <p className="p-6 text-center text-zinc-400">没有匹配的片段</p>
            )}
          </div>
        </Panel>
      )}
    </>
  );
}
