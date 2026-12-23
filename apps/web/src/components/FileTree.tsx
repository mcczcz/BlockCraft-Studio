import {
  ChevronsDownUp,
  ChevronsUpDown,
  FilePlus2,
  FolderPlus,
  LocateFixed,
  Search,
  Upload,
  X,
} from "lucide-react";
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { EditorSession } from "./editorTabs.js";
import { useProjectStore } from "../store/projectStore.js";
import { FileDialog } from "./FileDialog.js";
import { FileMenu, type MenuTarget } from "./FileMenu.js";
import { FileRows } from "./FileRows.js";
import { FileSearchResults } from "./FileSearchResults.js";
import {
  type FileRequest,
  type changeFiles,
  downloadFile,
  folderPaths,
  parentPath,
  within,
} from "./fileOperations.js";

interface FileTreeProps {
  title: string;
  paths: string[];
  resourcesOnly: boolean;
  selectedPath: string | null;
  onSelectFile: (path: string, range?: { start: number; end: number }) => void;
}

const tool =
  "grid size-7 shrink-0 place-items-center rounded-md text-zinc-400 hover:bg-ink/8 hover:text-ink disabled:opacity-35";

export function FileTree({
  title,
  paths,
  resourcesOnly,
  selectedPath,
  onSelectFile,
}: FileTreeProps) {
  const user = useProjectStore((s) => s.user);
  const projectId = useProjectStore((s) => s.projectId);
  const snapshot = useProjectStore((s) => s.snapshot);
  const applySnapshot = useProjectStore((s) => s.applySnapshot);
  const session = useContext(EditorSession);
  const storageKey = "studio-folders:" + (user?.id ?? "guest") + ":" + projectId;
  const [localDirs, setLocalDirs] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(storageKey) ?? "[]");
    } catch {
      return [];
    }
  });
  const folders = useMemo(
    () =>
      folderPaths(paths, [
        ...(resourcesOnly ? ["RP"] : ["BP", "RP"]),
        ...localDirs.filter(
          (dir) => (!resourcesOnly || within(dir, "RP")) && !Object.hasOwn(snapshot.files, dir),
        ),
      ]),
    [paths, resourcesOnly, localDirs, snapshot],
  );
  const [active, setActive] = useState("");
  const [query, setQuery] = useState("");
  const [content, setContent] = useState(false);
  const [collapsed, setCollapsed] = useState(new Set<string>());
  const [menu, setMenu] = useState<MenuTarget | null>(null);
  const closeMenu = useCallback(() => setMenu(null), []);
  const [request, setRequest] = useState<FileRequest | null>(null);
  const [notice, setNotice] = useState("");
  const search = useRef<HTMLInputElement>(null);
  const tree = useRef<HTMLDivElement>(null);
  const filter = query.trim().toLowerCase();
  const visible = useMemo(() => {
    if (!filter || content) return { paths, folders };
    const matches = (path: string) => path.toLowerCase().includes(filter);
    const files = paths.filter(matches);
    return { paths: files, folders: folderPaths(files, folders.filter(matches)) };
  }, [filter, content, paths, folders]);
  const currentFolder =
    active && folders.includes(active) ? active : parentPath(selectedPath ?? "");
  const directory =
    within(currentFolder, "RP") || within(currentFolder, "BP")
      ? currentFolder
      : resourcesOnly
        ? "RP"
        : "BP";
  const allCollapsed = folders.every((path) => collapsed.has(path));

  const reveal = useCallback((path: string) => {
    setCollapsed((previous) => new Set([...previous].filter((dir) => !within(path, dir))));
    requestAnimationFrame(() => {
      tree.current
        ?.querySelector('[data-path="' + CSS.escape(path) + '"]')
        ?.scrollIntoView({ block: "nearest" });
    });
  }, []);
  useEffect(() => {
    setActive("");
    if (selectedPath) reveal(selectedPath);
  }, [selectedPath, reveal]);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 3000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  function toggle(path: string) {
    setActive(path);
    if (filter) {
      setQuery("");
      reveal(path);
      return;
    }
    const next = new Set(collapsed);
    if (!next.delete(path)) next.add(path);
    setCollapsed(next);
  }

  function finish(result: ReturnType<typeof changeFiles>, path: string) {
    const files = result.snapshot.files;
    const derived = new Set(folderPaths(Object.keys(files), ["BP", "RP"]));
    const empty = result.folders.filter((dir) => !derived.has(dir));
    if (resourcesOnly) empty.push(...localDirs.filter((dir) => !within(dir, "RP")));
    setLocalDirs(empty);
    try {
      localStorage.setItem(storageKey, JSON.stringify(empty));
    } catch {
      setNotice("浏览器无法保存空目录，关闭页面后空目录将丢失。");
    }

    const previous = useProjectStore.getState().selectedPath;
    const selected = result.open ?? (previous && result.mapPath(previous));
    const changed =
      Object.keys(files).length !== Object.keys(snapshot.files).length ||
      Object.keys(files).some((key) => snapshot.files[key] !== files[key]);
    if (changed) {
      session?.remap(result.mapPath);
      applySnapshot(result.snapshot, selected);
    }
    setRequest(null);
    setQuery("");
    setActive(result.folders.includes(path) ? path : "");
    if (path) reveal(path);
    if (result.open) onSelectFile(result.open);
  }

  return (
    <div ref={tree} className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center justify-between gap-1 px-2 py-1.5">
        <span className="pl-1 text-xs font-semibold text-zinc-300">
          {title} <span className="font-normal text-zinc-400">{paths.length}</span>
        </span>
        <div className="flex">
          <button
            type="button"
            className={tool}
            title={"在 " + directory + " 新建文件"}
            aria-label="新建文件"
            onClick={() => setRequest({ action: "file", path: directory })}
          >
            <FilePlus2 size={15} />
          </button>
          <button
            type="button"
            className={tool}
            title={"在 " + directory + " 新建文件夹"}
            aria-label="新建文件夹"
            onClick={() => setRequest({ action: "folder", path: directory })}
          >
            <FolderPlus size={15} />
          </button>
          <button
            type="button"
            className={tool}
            title={"导入文件到 " + directory}
            aria-label="导入文件"
            onClick={() => setRequest({ action: "import", path: directory })}
          >
            <Upload size={15} />
          </button>
          <button
            type="button"
            className={tool}
            title="定位当前文件"
            disabled={!selectedPath}
            onClick={() => {
              setQuery("");
              setActive("");
              if (selectedPath) reveal(selectedPath);
            }}
          >
            <LocateFixed size={15} />
          </button>
          <button
            type="button"
            className={tool}
            title={allCollapsed ? "展开全部文件夹" : "折叠全部文件夹"}
            onClick={() => {
              setQuery("");
              setCollapsed(new Set(allCollapsed ? [] : folders));
            }}
          >
            {allCollapsed ? <ChevronsUpDown size={15} /> : <ChevronsDownUp size={15} />}
          </button>
        </div>
      </div>
      <div className="mx-2 mb-2 flex items-center rounded-lg border border-ink/10 bg-zinc-950/70 pl-2 text-zinc-400 focus-within:border-emerald-500">
        <Search size={14} className="shrink-0" />
        <input
          ref={search}
          className="min-h-8 w-full min-w-0 px-2 text-xs text-zinc-200 focus-visible:outline-none"
          aria-label={content ? "搜索文件内容" : "搜索文件名或路径"}
          placeholder={content ? "搜索文件内容" : "搜索文件名或路径"}
          spellCheck={false}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") setQuery("");
            if (
              !content &&
              filter &&
              e.key === "Enter" &&
              !e.nativeEvent.isComposing &&
              visible.paths[0]
            )
              onSelectFile(visible.paths[0]);
          }}
        />
        {query && (
          <button
            type="button"
            className={tool}
            title="清空搜索"
            onClick={() => {
              setQuery("");
              search.current?.focus();
            }}
          >
            <X size={14} />
          </button>
        )}
        <div className="mr-1 flex shrink-0 gap-0.5 border-l border-ink/8 pl-1">
          {["路径", "内容"].map((label, index) => (
            <button
              type="button"
              key={label}
              aria-pressed={content === (index === 1)}
              title={index ? "搜索所有文本文件的内容" : "搜索文件名或路径"}
              className="rounded px-1.5 py-1 text-[11px] hover:text-ink aria-pressed:bg-emerald-400/15 aria-pressed:text-emerald-300"
              onClick={() => {
                setContent(index === 1);
                search.current?.focus();
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {notice && (
        <p role="status" className="break-all px-3 pb-2 text-xs text-emerald-300">
          {notice}
        </p>
      )}
      {content && filter ? (
        <FileSearchResults paths={paths} query={query} onSelect={onSelectFile} />
      ) : !visible.folders.length && !visible.paths.length ? (
        <p className="p-4 text-center text-xs text-zinc-400">未找到文件或目录</p>
      ) : (
        <FileRows
          {...visible}
          query={filter}
          collapsed={collapsed}
          selected={selectedPath}
          activeFolder={active}
          onToggle={toggle}
          onSelect={(path) => {
            setActive("");
            onSelectFile(path);
          }}
          onMenu={setMenu}
          onRequest={setRequest}
        />
      )}
      {menu && (
        <FileMenu
          target={menu}
          onClose={closeMenu}
          onRequest={setRequest}
          onDownload={() => downloadFile(menu.path, snapshot.files[menu.path]!)}
          onCopyPath={async () => {
            try {
              await navigator.clipboard.writeText(menu.path);
              setNotice("已复制路径");
            } catch {
              setNotice("无法访问剪贴板，请手动复制 " + menu.path);
            }
          }}
        />
      )}
      {request && (
        <FileDialog
          request={request}
          folders={folders}
          resourcesOnly={resourcesOnly}
          onDone={finish}
          onClose={() => setRequest(null)}
        />
      )}
    </div>
  );
}
