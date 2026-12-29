import { FolderTree, SlidersHorizontal } from "lucide-react";
import { useProjectStore } from "../store/projectStore.js";
import { type WorkspaceProps, modules } from "../workspace.js";
import { EditorAI } from "./assistant/EditorAI.js";
import { FileContent } from "./FileContent.js";
import { FileTree } from "./FileTree.js";
import { TextureButton } from "./TexturePanel.js";

export function FilesWorkspace({ paths, section, navigate, module }: WorkspaceProps) {
  const selectedPath = useProjectStore((s) => s.selectedPath);
  const selectFile = useProjectStore((s) => s.selectFile);
  const selected = selectedPath && module.matches(selectedPath) ? selectedPath : null;
  const hasReferences = useProjectStore((s) => !!selected && s.references.byPath.has(selected));
  const editor =
    selected &&
    modules.find(
      (entry) => entry.id !== "resources" && entry.id !== "files" && entry.id !== "references" && entry.matches(selected),
    );
  const showTree = section === "list" || !selected;
  return (
    <>
      <aside
        className={`min-h-0 w-full shrink-0 flex-col border-ink/8 bg-zinc-900/60 md:flex md:w-64 md:border-r lg:w-72 xl:w-80 ${showTree ? "flex" : "hidden"}`}
      >
        {module.id === "resources" && (
          <div className="border-b border-ink/8 p-2">
            <TextureButton onSaved={() => navigate("resources", "edit")} />
          </div>
        )}
        <FileTree
          title={module.label}
          paths={paths}
          resourcesOnly={module.id === "resources"}
          selectedPath={selected}
          onSelectFile={(path, range) => {
            selectFile(path, range);
            navigate(module.id, "edit");
          }}
        />
      </aside>
      <div className={`min-w-0 flex-1 flex-col md:flex ${showTree ? "hidden" : "flex"}`}>
        <div className="flex min-h-14 shrink-0 flex-wrap items-center gap-2 border-b border-ink/8 px-2 py-2 md:px-4">
          <button type="button" className="action md:hidden" onClick={() => navigate(module.id)}>
            <FolderTree size={16} />
            目录
          </button>
          <code
            className="order-last w-full min-w-0 truncate text-xs text-zinc-400 sm:order-none sm:w-auto sm:flex-1"
            title={selected ?? undefined}
          >
            {selected ?? module.label}
          </code>
          {hasReferences && (
            <button
              type="button"
              className="action px-2 text-xs"
              onClick={() => navigate("references", "edit")}
            >
              引用
            </button>
          )}
          {selected && (
            <EditorAI kind={editor && editor.id === "scripts" ? "script" : "file"} path={selected} detail={module.label + " · " + selected} />
          )}
          {editor && (
            <button
              type="button"
              className="action ml-auto text-emerald-300"
              onClick={() => navigate(editor.id, "edit")}
            >
              <SlidersHorizontal size={16} />
              {editor.id === "scripts" ? "脚本 SAPI" : "可视化编辑"}
            </button>
          )}
        </div>
        <div className="min-h-0 flex-1" onFocusCapture={() => {
          if (selected && section === "list") navigate(module.id, "edit");
        }}>
          {selected ? (
            <FileContent key={selected} />
          ) : (
            <div className="grid h-full place-items-center text-zinc-400">选择文件以查看或编辑</div>
          )}
        </div>
      </div>
    </>
  );
}
