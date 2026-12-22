import {
  Copy,
  Download,
  FilePlus2,
  FolderInput,
  FolderPlus,
  Link,
  Pencil,
  Trash2,
  Upload,
} from "lucide-react";
import { useLayoutEffect, useRef } from "react";
import { type FileRequest, baseName, locked, parentPath } from "./fileOperations.js";

export interface MenuTarget {
  x: number;
  y: number;
  path: string;
  folder: boolean;
}

export function FileMenu({
  target,
  onClose,
  onRequest,
  onDownload,
  onCopyPath,
}: {
  target: MenuTarget;
  onClose: () => void;
  onRequest: (request: FileRequest) => void;
  onDownload: () => void;
  onCopyPath: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const { x, y, path, folder } = target;
  const inPack = /^(BP|RP)(\/|$)/.test(path);
  const dir = inPack && (folder ? path : parentPath(path));
  useLayoutEffect(() => {
    const menu = ref.current!;
    menu.style.left = Math.max(6, Math.min(x, window.innerWidth - menu.offsetWidth - 6)) + "px";
    menu.style.top = Math.max(6, Math.min(y, window.innerHeight - menu.offsetHeight - 6)) + "px";
    menu.querySelector("button")?.focus({ preventScroll: true });
    function dismiss(e: Event) {
      if (!menu.contains(e.target as Node)) onClose();
    }
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("pointerdown", dismiss, true);
    window.addEventListener("focusin", dismiss);
    window.addEventListener("scroll", dismiss, true);
    window.addEventListener("resize", onClose);
    window.addEventListener("keydown", escape);
    return () => {
      window.removeEventListener("pointerdown", dismiss, true);
      window.removeEventListener("focusin", dismiss);
      window.removeEventListener("scroll", dismiss, true);
      window.removeEventListener("resize", onClose);
      window.removeEventListener("keydown", escape);
    };
  }, [x, y, onClose]);

  const row =
    "flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left text-sm hover:bg-ink/7 focus-visible:bg-ink/7";
  return (
    <div
      ref={ref}
      className="fixed z-50 max-h-[96dvh] w-48 overflow-y-auto rounded-xl border border-ink/10 bg-zinc-900 p-1.5 text-zinc-200 shadow-xl"
      onContextMenu={(e) => e.preventDefault()}
      onClick={onClose}
    >
      <div
        className="truncate border-b border-ink/8 px-2 py-1.5 text-xs text-zinc-400"
        title={path}
      >
        {baseName(path)}
      </div>
      {dir && (
        <>
          <button
            type="button"
            className={row}
            onClick={() => onRequest({ action: "file", path: dir })}
          >
            <FilePlus2 size={15} />
            新建文件
          </button>
          <button
            type="button"
            className={row}
            onClick={() => onRequest({ action: "folder", path: dir })}
          >
            <FolderPlus size={15} />
            新建文件夹
          </button>
          <button
            type="button"
            className={row}
            onClick={() => onRequest({ action: "import", path: dir })}
          >
            <Upload size={15} />
            导入文件
          </button>
          <hr className="my-1 border-ink/8" />
        </>
      )}
      {!locked(path) && (
        <>
          {inPack && (
            <button
              type="button"
              className={row}
              onClick={() => onRequest({ action: "rename", path })}
            >
              <Pencil size={15} />
              重命名<kbd className="ml-auto text-xs text-zinc-400">F2</kbd>
            </button>
          )}
          <button type="button" className={row} onClick={() => onRequest({ action: "move", path })}>
            <FolderInput size={15} />
            移动到…
          </button>
          <button type="button" className={row} onClick={() => onRequest({ action: "copy", path })}>
            <Copy size={15} />
            复制到…
          </button>
        </>
      )}
      <button type="button" className={row} onClick={onCopyPath}>
        <Link size={15} />
        复制路径
      </button>
      {!folder && (
        <button type="button" className={row} onClick={onDownload}>
          <Download size={15} />
          下载文件
        </button>
      )}
      {!locked(path) && (
        <>
          <hr className="my-1 border-ink/8" />
          <button
            type="button"
            className={row + " danger"}
            onClick={() => onRequest({ action: "delete", path })}
          >
            <Trash2 size={15} />
            删除<kbd className="ml-auto text-xs">Del</kbd>
          </button>
        </>
      )}
    </div>
  );
}
