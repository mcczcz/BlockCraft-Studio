import { ArrowLeft, Trash2 } from "lucide-react";
import { useState } from "react";
import type { Assistant } from "./useAssistant.js";

export function ThreadList({ assistant: a, onBack }: { assistant: Assistant; onBack: () => void }) {
  const [deleting, setDeleting] = useState<string>();
  const { thread, summaries, loading } = a.history;
  return (
    <section className="flex min-h-0 flex-1 flex-col">
      <div className="shrink-0 border-b border-ink/8 px-3 pb-3">
        <button type="button" className="action px-0 text-xs" onClick={onBack}>
          <ArrowLeft size={14} /> 返回对话
        </button>
        <h3 className="font-semibold">当前项目的对话</h3>
        <p className="mt-1 text-xs text-zinc-400">
          历史和待确认草稿仅保存在本机浏览器。删除对话不会撤销已应用的修改。
        </p>
      </div>
      <div className="min-h-0 flex-1 space-y-1 overflow-y-auto p-2">
        {!summaries.length && <p className="p-3 text-sm text-zinc-400">暂无对话记录。</p>}
        {summaries.map(({ id, title, pending, updatedAt }) => (
          <div key={id} className="rounded-lg border border-ink/8">
            <div className="flex items-center gap-1 p-1">
              <button
                type="button"
                disabled={loading}
                className="min-w-0 flex-1 rounded-lg p-2 text-left hover:bg-ink/5"
                onClick={async () => {
                  if (id === thread.id || await a.selectThread(id)) onBack();
                }}
              >
                <span className="block truncate text-sm">{title}</span>
                <span className="mt-1 flex flex-wrap gap-2 text-xs text-zinc-400">
                  {new Date(updatedAt).toLocaleString()}
                  {id === thread.id && <span className="text-emerald-300">当前</span>}
                  {pending && <span className="text-amber-300">草稿待确认</span>}
                </span>
              </button>
              <button
                type="button"
                className="action danger px-2"
                aria-label={`删除对话：${title}`}
                disabled={loading}
                onClick={() => setDeleting(id)}
              >
                <Trash2 size={15} />
              </button>
            </div>
            {deleting === id && (
              <div className="border-t border-ink/10 p-2 text-xs">
                <p>{pending ? "永久删除这段对话和未应用的草稿？" : "永久删除这段本机对话？"}</p>
                <div className="mt-1 flex justify-end gap-1">
                  <button type="button" className="action text-xs" onClick={() => setDeleting(undefined)}>
                    取消
                  </button>
                  <button
                    type="button"
                    className="action danger text-xs"
                    disabled={loading}
                    onClick={async () => {
                      await a.removeThread(id);
                      setDeleting(undefined);
                    }}
                  >
                    确认删除
                  </button>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
