import {
  Box,
  ChevronDown,
  ChevronRight,
  Ellipsis,
  FileCode2,
  FileJson,
  FileText,
  Folder,
  FolderOpen,
  Image as ImageIcon,
  Layers,
  Music,
  Terminal,
} from "lucide-react";
import { type ReactNode, useMemo, useState } from "react";
import { useProjectStore } from "../store/projectStore.js";
import type { MenuTarget } from "./FileMenu.js";
import { type FileRequest, baseName, locked, parentPath, within } from "./fileOperations.js";

function FileIcon({ path }: { path: string }) {
  const icon = "size-3.5 shrink-0 ";
  if (/\.jsonc?$/i.test(path)) return <FileJson className={icon + "text-amber-400"} />;
  if (/\.(png|tga|jpe?g)$/i.test(path)) return <ImageIcon className={icon + "text-sky-300"} />;
  if (/\.(lang|txt|md)$/i.test(path)) return <FileText className={icon + "text-zinc-400"} />;
  if (/\.(ogg|wav|fsb)$/i.test(path)) return <Music className={icon + "text-sky-300"} />;
  if (/\.mcfunction$/i.test(path)) return <Terminal className={icon + "text-emerald-400"} />;
  return <FileCode2 className={icon + "text-emerald-400"} />;
}

interface Row {
  path: string;
  folder: boolean;
}

interface Props {
  paths: string[];
  folders: string[];
  query: string;
  collapsed: Set<string>;
  selected: string | null;
  activeFolder: string;
  onToggle: (path: string) => void;
  onSelect: (path: string) => void;
  onMenu: (menu: MenuTarget) => void;
  onRequest: (request: FileRequest) => void;
}

export function FileRows({
  paths,
  folders,
  query,
  collapsed,
  selected,
  activeFolder,
  onToggle,
  onSelect,
  onMenu,
  onRequest,
}: Props) {
  const issues = useProjectStore((state) => state.validation.issues);
  const [dragging, setDragging] = useState("");
  const [over, setOver] = useState("");
  const children = useMemo(() => {
    const nodes = new Map<string, Row[]>();
    function add(path: string, folder: boolean) {
      const parent = parentPath(path);
      const list = nodes.get(parent) ?? [];
      list.push({ path, folder });
      nodes.set(parent, list);
    }
    for (const dir of folders) add(dir, true);
    for (const path of paths) add(path, false);
    return nodes;
  }, [paths, folders]);
  const problems = useMemo(() => {
    const result = new Map<string, { count: number; error: boolean; message: string }>();
    for (const issue of issues) {
      const group = result.get(issue.path) ?? { count: 0, error: false, message: issue.message };
      group.count++;
      group.error ||= issue.severity === "error";
      result.set(issue.path, group);
    }
    return result;
  }, [issues]);

  function renderChildren(parent: string, depth: number): ReactNode {
    return children.get(parent)?.map(({ path, folder }) => {
      const pack = path === "BP" || path === "RP";
      const expanded = !!query || !collapsed.has(path);
      const highlighted = folder ? activeFolder === path : selected === path;
      const problem = problems.get(path);
      const indent = 8 + Math.min(depth, 7) * 13;
      const canDrop =
        folder &&
        (within(path, "BP") || within(path, "RP")) &&
        (!dragging || (!within(path, dragging) && parentPath(dragging) !== path));
      const Arrow = expanded ? ChevronDown : ChevronRight;
      const Icon = path === "BP" ? Box : path === "RP" ? Layers : expanded ? FolderOpen : Folder;
      return (
        <li key={(folder ? "d" : "f") + path}>
          <div
            data-path={path}
            className={
              "group flex items-center rounded-md text-xs " +
              (over === path
                ? "bg-emerald-500/20 ring-1 ring-inset ring-emerald-400"
                : highlighted
                  ? "bg-emerald-500/13 text-emerald-300"
                  : "text-zinc-300 hover:bg-ink/6")
            }
            draggable={!locked(path)}
            onDragStart={(event) => {
              setDragging(path);
              event.dataTransfer.effectAllowed = "move";
              event.dataTransfer.setData("text/plain", path);
            }}
            onDragEnd={() => {
              setDragging("");
              setOver("");
            }}
            onDragOver={(event) => {
              if (!canDrop || (!dragging && !event.dataTransfer.types.includes("Files"))) return;
              event.preventDefault();
              event.dataTransfer.dropEffect = dragging ? "move" : "copy";
              setOver(path);
            }}
            onDragLeave={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver("");
            }}
            onDrop={(event) => {
              event.preventDefault();
              setOver("");
              if (!canDrop) return;
              if (dragging) onRequest({ action: "move", path: dragging, destination: path });
              else if (event.dataTransfer.files.length)
                onRequest({
                  action: "import",
                  path,
                  uploads: Array.from(event.dataTransfer.files),
                });
            }}
            onContextMenu={(event) => {
              event.preventDefault();
              onMenu({ x: event.clientX, y: event.clientY, path, folder });
            }}
          >
            <button
              type="button"
              title={path}
              aria-expanded={folder ? expanded : undefined}
              aria-current={!folder && selected === path ? "true" : undefined}
              className="flex min-h-7 min-w-0 flex-1 items-center gap-1.5 py-1 text-left"
              style={{ paddingLeft: indent + (folder ? 0 : 20) }}
              onClick={() => (folder ? onToggle(path) : onSelect(path))}
              onKeyDown={(event) => {
                if (locked(path) || (event.key !== "F2" && event.key !== "Delete")) return;
                if (event.key === "F2" && !/^(BP|RP)\//.test(path)) return;
                event.preventDefault();
                onRequest({ action: event.key === "F2" ? "rename" : "delete", path });
              }}
            >
              {folder ? (
                <>
                  <Arrow size={14} className="shrink-0 text-zinc-400" />
                  <Icon
                    size={15}
                    className={
                      path === "RP" ? "shrink-0 text-sky-300" : "shrink-0 text-emerald-400"
                    }
                  />
                </>
              ) : (
                <FileIcon path={path} />
              )}
              <span className={pack ? "truncate font-semibold" : "truncate"}>{baseName(path)}</span>
              {pack && (
                <span className="shrink-0 text-zinc-400">
                  {path === "BP" ? "行为包" : "资源包"}
                </span>
              )}
              {problem && (
                <span
                  title={problem.message}
                  className={
                    "ml-auto text-[11px] " + (problem.error ? "text-red-300" : "text-amber-300")
                  }
                >
                  {problem.count}
                </span>
              )}
            </button>
            <button
              type="button"
              aria-label={path + " 更多操作"}
              title="更多操作"
              className="grid size-7 shrink-0 place-items-center rounded text-zinc-400 hover:bg-ink/10 hover:text-ink md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100 [@media(pointer:coarse)]:opacity-100"
              onClick={(event) => {
                const rect = event.currentTarget.getBoundingClientRect();
                onMenu({ x: rect.left, y: rect.bottom, path, folder });
              }}
            >
              <Ellipsis size={15} />
            </button>
          </div>
          {folder && expanded && (
            <ul
              className="relative before:pointer-events-none before:absolute before:inset-y-0 before:left-(--guide) before:w-px before:bg-ink/8"
              style={{ "--guide": indent + 6 + "px" } as React.CSSProperties}
            >
              {children.has(path) ? (
                renderChildren(path, depth + 1)
              ) : (
                <li style={{ paddingLeft: indent + 26 }} className="py-1 text-[11px] text-zinc-400">
                  空文件夹
                </li>
              )}
            </ul>
          )}
        </li>
      );
    });
  }

  return (
    <ul className="min-h-0 flex-1 select-none overflow-auto px-1.5 pb-3">
      {renderChildren("", 0)}
    </ul>
  );
}
