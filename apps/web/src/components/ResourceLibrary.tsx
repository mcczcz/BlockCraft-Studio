import { AnalysisNotice } from "./AnalysisNotice.js";
import { listRegisteredItems, VirtualFileSystem } from "@mc-studio/bedrock";
import {
  ArrowLeft,
  Code2,
  Ellipsis,
  FolderClosed,
  Network,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { useProjectStore } from "../store/projectStore.js";
import type { Navigate } from "../workspace.js";
import { ItemWorkshop } from "./ItemWorkshop.js";
import { ChangePreview } from "./ChangePreview.js";
import { copyDefinition, suggestDefinitionId } from "./copyResource.js";
import { ResourceLanguages } from "./LanguagesWorkspace.js";
import { Panel } from "./Panel.js";
import { EditorAI } from "./assistant/EditorAI.js";
import { labels, resourceImpact, type LibraryId } from "./resourceImpact.js";

function sourceLabel(kind: LibraryId) {
  return kind === "functions" || kind === "behavior_texts" ? "源码" : "JSON";
}

const libraryTitles: Partial<Record<LibraryId, string>> = {
  items: "物品库",
  blocks: "方块库",
  entities: "实体库",
  recipes: "合成配方",
  textures: "贴图库",
};

export function libraryTitle(kind: LibraryId): string {
  return libraryTitles[kind] ?? labels[kind];
}

type Library = { kind: LibraryId; navigate: Navigate };
type Resource = Library & { path: string; title: string };

function CopyDefinitionPanel({ kind, path, onClose, onOpen }: {
  kind: "blocks" | "entities";
  path: string;
  onClose: () => void;
  onOpen: (file: string) => void;
}) {
  const namespace = useProjectStore((s) => s.namespace);
  const snapshot = useProjectStore((s) => s.snapshot);
  const [preview, setPreview] = useState<ReturnType<typeof copyDefinition>>();
  const [suggestion] = useState(() => suggestDefinitionId(snapshot, kind, path));
  const [error, setError] = useState("");
  const block = kind === "blocks";
  return (
    <Panel title={"复制" + labels[kind]} layout="confirm" onClose={onClose}>
      <form className="grid gap-4 p-4" onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        try {
          setError("");
          setPreview(copyDefinition(snapshot, kind, path, namespace, String(data.get("id")).trim(),
            data.has("related"), data.has("translations")));
        } catch (err) {
          setError(err instanceof Error ? err.message : String(err));
        }
      }}>
        <code className="break-all text-xs text-zinc-400">{path}</code>
        <label className="grid gap-1">
          新{labels[kind]} ID
          <span className="flex items-center gap-1">
            <code className="text-xs">{namespace}:</code>
            <input className="control min-w-0 flex-1" name="id" required maxLength={64}
              pattern="[a-z][a-z0-9_]*" defaultValue={suggestion} autoCapitalize="off" />
          </span>
        </label>
        <label><input type="checkbox" name="translations" defaultChecked /> 复制已有的名称翻译</label>
        <label>
          <input type="checkbox" name="related" defaultChecked /> {block ? "复制绑定的战利品表，更新自身掉落" : "复制匹配的生成规则"}
        </label>
        <p className="text-xs leading-relaxed text-zinc-400">
          {block ? "材质和模型仍共用。取消复制战利品表时保留原表引用。" : "只复制行为定义，不生成客户端实体、模型或贴图。"}
          不修改原资源及其他文件对它的引用。
        </p>
        {error && <p role="alert" className="break-all text-red-300">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className="action" onClick={onClose}>取消</button>
          <button type="submit" className="action primary">预览变更</button>
        </div>
      </form>
      {preview && <ChangePreview change={preview} action="复制" onClose={() => setPreview(undefined)}
        onApplied={() => onOpen(preview.target)} />}
    </Panel>
  );
}

export function LibraryHeader({
  kind,
  navigate,
  count,
  query,
  setQuery,
  placeholder,
  filter,
  children,
}: Library & {
  count: number;
  query: string;
  setQuery: (value: string) => void;
  placeholder?: string;
  filter?: ReactNode;
  children?: ReactNode;
}) {
  const label = labels[kind];
  const heading = libraryTitle(kind);
  const showSearch = count > 3 || query.length > 0 || !!filter;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-lg font-semibold sm:text-xl">{heading}</h1>
        <span className="chip tabular-nums">{count}</span>
        {kind !== "manifests" && <button
          type="button"
          className="action primary ml-auto"
          onClick={() => navigate(kind, "create")}
        >
          <Plus size={16} />
          新建{label}
        </button>}
        {children && <div className="flex flex-wrap items-center gap-1.5">{children}</div>}
      </div>
      {showSearch && (
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-0 flex-[1_1_12rem]">
            <Search
              size={15}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400"
            />
            <input
              type="search"
              className="control w-full bg-zinc-900 pl-9"
              aria-label={"搜索" + label}
              placeholder={placeholder ?? "搜索名称、ID 或路径"}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          {filter}
        </div>
      )}
    </div>
  );
}

export function ResourceCard({
  children,
  valid = true,
  ...resource
}: Resource & {
  children: ReactNode;
  valid?: boolean;
}) {
  const { path, kind, navigate, title } = resource;
  const selectFile = useProjectStore((s) => s.selectFile);
  function open(mode: "edit" | "code") {
    selectFile(path);
    navigate(kind, mode);
  }
  return (
    <div className="surface-interactive flex min-w-0 flex-col overflow-hidden rounded-xl border border-ink/9 bg-zinc-900">
      <button
        type="button"
        title={path}
        className="block w-full min-w-0 flex-1 text-left"
        aria-label={(valid ? "编辑 " : "编辑 JSON ") + title}
        onClick={() => open(valid ? "edit" : "code")}
      >
        {children}
      </button>
      <div className="@container flex flex-wrap items-center gap-0.5 border-t border-ink/8 px-1 py-0.5">
        {valid && (
          <button
            type="button"
            className="action min-h-8 gap-1 px-2 text-xs text-emerald-300"
            aria-label={"编辑 " + path}
            title="编辑"
            onClick={() => open("edit")}
          >
            <Pencil size={14} />
            <span className="hidden @[12rem]:inline">编辑</span>
          </button>
        )}
        {kind !== "textures" && (
          <button
            type="button"
            className="action min-h-8 gap-1 px-2 text-xs"
            title={"编辑 " + sourceLabel(kind)}
            aria-label={"编辑 " + sourceLabel(kind) + " " + path}
            onClick={() => open("code")}
          >
            <Code2 size={15} />
            <span className="hidden @[12rem]:inline">{sourceLabel(kind)}</span>
          </button>
        )}
        <div className="ml-auto">
          {kind !== "manifests" && <ResourceMenu {...resource} />}
        </div>
      </div>
    </div>
  );
}

export function ResourceEditorHeader({
  gui,
  subtitle,
  backLabel,
  onBack,
  extra,
  ...resource
}: Resource & {
  gui: boolean;
  subtitle?: string;
  backLabel?: string;
  onBack?: () => void;
  extra?: ReactNode;
}) {
  const { kind, title, path, navigate } = resource;
  const heading = backLabel ?? libraryTitle(kind);
  const header = useRef<HTMLDivElement>(null);
  const [compact, setCompact] = useState(false);
  useLayoutEffect(() => {
    const element = header.current!;
    const resize = () => setCompact(element.clientWidth < 768);
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const ai =
    kind === "items"
      ? "item"
      : kind === "blocks"
        ? "block"
        : kind === "loot_tables"
          ? "loot"
          : kind === "recipes"
            ? "recipe"
            : "file";
  const actions = (close?: () => void) => (
    <>
      {extra}
      {(kind === "items" || kind === "blocks" || kind === "entities") && (
        <ResourceLanguages key={path} path={path} navigate={navigate} />
      )}
      <EditorAI kind={ai} path={path} label={compact ? "AI 辅助" : "AI"} onLeave={close} />
    </>
  );
  return (
    <div ref={header} className="shrink-0 border-b border-ink/8 bg-zinc-900/50">
      <div className={compact
        ? "grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 px-3 py-2"
        : "mx-auto flex max-w-7xl items-center gap-2 px-6 py-2 lg:px-8"
      }>
        <button
          type="button"
          className="action min-h-8 px-2 text-[13px] text-zinc-300"
          aria-label={"返回" + heading}
          onClick={() => (onBack ? onBack() : navigate(kind))}
        >
          <ArrowLeft size={16} />
          {!compact && heading}
        </button>
        <div className={compact ? "min-w-0" : "min-w-0 flex-1 border-l border-ink/8 pl-3.5"}>
          <h1 className="text-base font-semibold leading-snug [overflow-wrap:anywhere]" title={title}>
            {title}
          </h1>
          {(subtitle || path) !== title && (
            <code className="block font-mono text-xs text-zinc-400 [overflow-wrap:anywhere]" title={path}>
              {subtitle || path}
            </code>
          )}
        </div>
        <div className={`flex gap-0.5 rounded-lg border border-ink/8 bg-ink/[0.03] p-0.5 ${compact ? "order-last col-span-full" : "shrink-0"}`}>
          <button
            type="button"
            aria-pressed={gui}
            className="action min-h-8 flex-1 rounded-md px-2.5 text-[13px]"
            onClick={() => navigate(kind, "edit")}
          >
            <SlidersHorizontal size={14} />
            可视化
          </button>
          <button
            type="button"
            aria-pressed={!gui}
            className="action min-h-8 flex-1 rounded-md px-2.5 text-[13px]"
            onClick={() => navigate(kind, "code")}
          >
            <Code2 size={14} />
            {sourceLabel(kind)}
          </button>
        </div>
        {!compact && actions()}
        {(compact || kind !== "manifests") && (
          <ResourceMenu key={path} {...resource} actions={compact ? actions : undefined} />
        )}
      </div>
    </div>
  );
}

function ResourceMenu({ actions, ...resource }: Resource & {
  actions?: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const label = actions ? "更多操作" : labels[resource.kind] + "操作";
  const close = () => setOpen(false);
  return (
    <>
      <button
        type="button"
        className="action min-h-8 px-2"
        aria-label={label + " " + resource.path}
        title={label}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <Ellipsis size={17} />
      </button>
      {open && <ResourceDialog {...resource} onClose={close} actions={actions?.(close)} />}
    </>
  );
}

function ResourceDialog({
  kind,
  path,
  title,
  navigate,
  onClose,
  actions,
}: Resource & { onClose: () => void; actions?: ReactNode }) {
  const [mode, setMode] = useState<"menu" | "delete" | "copy" | "save">("menu");
  const snapshot = useProjectStore((s) => s.snapshot);
  const references = useProjectStore((s) => s.references);
  const ready = useProjectStore((s) => s.analysisStatus === "ready");
  const selectFile = useProjectStore((s) => s.selectFile);
  const selectedPath = useProjectStore((s) => s.selectedPath);
  const removeItem = useProjectStore((s) => s.removeItem);
  const removeRecipe = useProjectStore((s) => s.removeRecipe);
  const applySnapshot = useProjectStore((s) => s.applySnapshot);
  const label = labels[kind];
  function go(target: "references" | "files" | "items", file = path) {
    onClose();
    selectFile(file);
    navigate(target, "edit");
  }
  if (mode === "copy" && (kind === "blocks" || kind === "entities")) {
    return (
      <CopyDefinitionPanel
        kind={kind}
        path={path}
        onClose={onClose}
        onOpen={(file) => {
          onClose();
          selectFile(file);
          navigate(kind, "edit");
        }}
      />
    );
  }
  if (mode === "copy" || mode === "save") {
    const items = listRegisteredItems(VirtualFileSystem.fromSnapshot(snapshot));
    return (
      <ItemWorkshop
        mode={mode}
        items={items}
        selected={items.find((item) => item.path === path)}
        onClose={onClose}
        onOpen={(file) => go("items", file)}
      />
    );
  }
  const nodes = references.byPath.get(path);
  const uses = nodes?.reduce(
    (sum, node) => sum + node.incoming.filter((link) => link.from !== node.key).length,
    0,
  );
  const identity = (
    <div className="min-w-0 space-y-1 rounded-lg bg-ink/5 p-3">
      <strong className="block break-all">{title}</strong>
      <code className="block break-all text-xs text-zinc-400">{path}</code>
    </div>
  );
  if (mode === "menu")
    return (
      <Panel title={label + "操作"} layout="confirm" onClose={onClose}>
        <div className="grid gap-1 p-3">
          {identity}
          {actions && (
            <div className="grid gap-1 border-b border-ink/8 pb-1 [&>.action]:justify-start [&>.action]:px-2.5 [&>.action]:text-sm [&>.action>span]:inline">
              {actions}
            </div>
          )}
          {nodes?.length ? (
            <button type="button" className="action justify-start" onClick={() => go("references")}>
              <Network size={16} />
              查看引用关系 · {uses} 处引用
            </button>
          ) : null}
          {kind === "items" && (
            <>
              <button
                type="button"
                className="action justify-start"
                onClick={() => setMode("copy")}
              >
                复制物品
              </button>
              <button
                type="button"
                className="action justify-start"
                onClick={() => setMode("save")}
              >
                保存为个人模板
              </button>
            </>
          )}
          {(kind === "blocks" || kind === "entities") && (
            <button type="button" className="action justify-start" onClick={() => setMode("copy")}>
              复制{label}
            </button>
          )}
          <button type="button" className="action justify-start" onClick={() => go("files")}>
            <FolderClosed size={16} />
            在项目文件中查看
          </button>
          {kind !== "manifests" && (
            <button
              type="button"
              className="action danger justify-start"
              onClick={() => setMode("delete")}
            >
              <Trash2 size={16} />
              删除{label}
            </button>
          )}
        </div>
      </Panel>
    );
  if (!ready) return (
    <Panel title={"删除" + label} layout="confirm" onClose={onClose}>
      <AnalysisNotice />
    </Panel>
  );
  const affected = resourceImpact(kind, path, snapshot, references);
  function remove() {
    if (kind === "items") removeItem(path);
    else if (kind === "recipes") removeRecipe(path);
    else {
      const vfs = VirtualFileSystem.fromSnapshot(snapshot);
      vfs.delete(path);
      applySnapshot(vfs.toSnapshot(), selectedPath === path ? null : selectedPath);
    }
    onClose();
    navigate(kind);
  }
  return (
    <Panel key="delete" title={"删除" + label} layout="confirm" onClose={onClose}>
      <div className="space-y-4 p-4">
        {identity}
        <p>只删除此文件，保留其他资源。删除后可撤销。</p>
        {affected.size ? (
          <div className="space-y-2">
            <p className="text-amber-300">以下 {affected.size} 个关联文件可能受到影响</p>
            <div className="max-h-52 overflow-y-auto">
              {Array.from(affected, ([file, roles]) => (
                <button
                  type="button"
                  key={file}
                  className="block w-full rounded-lg p-2 text-left text-xs hover:bg-ink/7"
                  title="打开关联文件"
                  onClick={() => go("files", file)}
                >
                  <span className="block break-all text-zinc-400">
                    {Array.from(roles).join("、")}
                  </span>
                  <code className="break-all text-emerald-300">{file}</code>
                </button>
              ))}
            </div>
            {kind === "items" && nodes?.length ? (
              <button
                type="button"
                className="action ghost-outline"
                onClick={() => go("references")}
              >
                查看或替换引用
              </button>
            ) : null}
          </div>
        ) : (
          <p className="text-zinc-300">未发现已识别的关联文件。</p>
        )}
        <p className="text-xs leading-relaxed text-zinc-400">
          {references.skipped.length > 0 && "部分文件未能解析。"}
          仅列出可识别的关联，脚本和外部引用请自行确认。
        </p>
        <div className="flex justify-end gap-2">
          <button type="button" className="action" onClick={onClose}>
            取消
          </button>
          <button
            type="button"
            className="action bg-red-600 text-[#fff] hover:bg-red-500 hover:text-[#fff]"
            onClick={remove}
          >
            确认删除
          </button>
        </div>
      </div>
    </Panel>
  );
}
