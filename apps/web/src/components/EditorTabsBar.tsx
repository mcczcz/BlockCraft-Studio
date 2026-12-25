import { ArrowLeft, ArrowRight, Command, FileCode2, Link2, X } from "lucide-react";
import { type MutableRefObject, useEffect, useMemo, useRef, useState } from "react";
import { flushProject, useProjectStore } from "../store/projectStore.js";
import { modules, type Navigate } from "../workspace.js";
import { FileDialog } from "./FileDialog.js";
import { FileSearchResults } from "./FileSearchResults.js";
import { Panel } from "./Panel.js";
import { issueRange } from "./ValidationPanel.js";
import { baseName, folderPaths, locked } from "./fileOperations.js";
import type { TabController } from "./editorTabs.js";
import { RelatedResources } from "./RelatedResources.js";
import { resourceDirectory, type ResourceDirectory } from "./resourceDirectory.js";
import { quickSearch, scopes, type SearchScope } from "./quickSearch.js";

type Picker = "files" | "commands" | "search" | "rename" | "definition";
const titles = {
  files: "快速打开 · 项目搜索",
  commands: "命令面板",
  search: "全项目搜索",
  rename: "重命名文件",
  definition: "跳转到定义",
};
const tool = "action min-h-8 rounded-md px-2 text-xs text-zinc-400";

function shortcutPriority(path: string) {
  if (/\.png$/i.test(path)) return 0;
  if (/^(BP\/recipes|RP\/models)\//i.test(path)) return 1;
  if (path.endsWith("/zh_CN.lang")) return 2;
  if (/\.lang$/i.test(path)) return 4;
  return 3;
}

export function EditorTabsBar({
  controller,
  navigate,
  openPickerRef,
}: {
  controller: TabController;
  navigate: Navigate;
  openPickerRef?: MutableRefObject<((kind: "files" | "commands" | "search") => void) | null>;
}) {
  const { tabs, current, open, close, travel, session } = controller;
  const snapshot = useProjectStore((s) => s.snapshot);
  const selectFile = useProjectStore((s) => s.selectFile);
  const references = useProjectStore((s) => s.references);
  const validation = useProjectStore((s) => s.validation);
  const applySnapshot = useProjectStore((s) => s.applySnapshot);
  const [picker, setPicker] = useState<Picker | null>(null);
  const [related, setRelated] = useState(false);
  const [scope, setScope] = useState<SearchScope>("全部");
  const ready = useProjectStore((s) => s.analysisStatus === "ready");
  const inline = !!current && /^BP\/(items|blocks|entities)\//i.test(current);
  const needsDirectory = picker === "files" || related || inline;
  // Refresh inline links with the analysis result, not on every keystroke in the editor.
  const searchSnapshot = picker === "files" || related ? snapshot : null;
  const directory = useMemo<ResourceDirectory>(
    () =>
      needsDirectory
        ? resourceDirectory(searchSnapshot ?? useProjectStore.getState().snapshot, references)
        : new Map(),
    [needsDirectory, searchSnapshot, references],
  );
  const file = current ? directory.get(current) : undefined;
  const shortcuts = file
    ? [...new Set([...file.uses.keys(), ...file.users.keys()])]
        .filter((path) => snapshot.files[path])
        .sort((a, b) => shortcutPriority(a) - shortcutPriority(b))
        .slice(0, 5)
    : [];
  const [menu, setMenu] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const active = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const results = useRef<HTMLDivElement>(null);
  const dragging = useRef("");
  useEffect(() => {
    active.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [current, tabs]);
  useEffect(() => {
    if (picker) input.current?.focus();
  }, [picker]);
  useEffect(() => {
    results.current?.children[index]?.scrollIntoView({ block: "nearest" });
  }, [index, picker, query, scope]);

  function show(kind: Picker, text = "") {
    setMenu(null);
    setScope("全部");
    setIndex(0);
    setQuery(text);
    setPicker(kind);
  }
  if (openPickerRef) {
    openPickerRef.current = (kind) => show(kind);
  }
  function locate(path: string, range?: { start: number; end: number }) {
    setPicker(null);
    selectFile(path, range);
    navigate("files", "edit");
  }
  function definition(path: string, pointer?: string) {
    const file = snapshot.files[path];
    locate(
      path,
      file?.kind === "text" && pointer?.startsWith("/")
        ? issueRange(file.content, { pointer })
        : undefined,
    );
  }
  function jump() {
    const word = session.cursor.current?.() ?? "";
    const matches = Array.from(references.nodes.values()).filter((n) => n.path && n.id === word);
    const match = matches[0];
    if (matches.length === 1 && match?.path) definition(match.path, match.pointer);
    else show("definition", word);
  }
  const commands = [
    { name: "快速打开文件与项目搜索", keys: "Ctrl+P", run: () => show("files") },
    { name: "全项目搜索", keys: "Ctrl+Shift+F", run: () => show("search") },
    { name: "保存项目", keys: "Ctrl+S", run: () => void flushProject().catch(() => {}) },
    { name: "跳转到定义", keys: "F12", run: jump },
    {
      name: "重命名文件",
      keys: "F2",
      disabled: !current || locked(current),
      run: () => show("rename"),
    },
    { name: "上一个编辑位置", keys: "Alt+←", disabled: !controller.back, run: () => travel(-1) },
    { name: "下一个编辑位置", keys: "Alt+→", disabled: !controller.forward, run: () => travel(1) },
    { name: "上一个标签", keys: "Alt+[", disabled: !tabs.length, run: () => controller.cycle(-1) },
    { name: "下一个标签", keys: "Alt+]", disabled: !tabs.length, run: () => controller.cycle(1) },
    {
      name: "关闭当前标签",
      keys: "Ctrl+Alt+W",
      disabled: !current,
      run: () => current && close([current]),
    },
    {
      name: "关闭其他标签",
      keys: "",
      disabled: !current || tabs.length < 2,
      run: () => close(tabs.filter((t) => t.path !== current).map((t) => t.path)),
    },
    {
      name: "关闭全部标签",
      keys: "",
      disabled: !tabs.length,
      run: () => close(tabs.map((t) => t.path)),
    },
  ];
  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (event.isComposing || event.defaultPrevented || event.getModifierState("AltGraph")) return;
      const key = event.key.toLowerCase();
      const ctrl = event.ctrlKey || event.metaKey;
      const chord =
        (ctrl ? "Ctrl+" : "") +
        (event.shiftKey ? "Shift+" : "") +
        (event.altKey ? "Alt+" : "") +
        (key === "arrowleft" ? "←" : key === "arrowright" ? "→" : key.toUpperCase());
      if (document.querySelector("dialog[open]")) {
        if (chord === "Ctrl+S") {
          event.preventDefault();
          const dialog = event.target instanceof Element ? event.target.closest("dialog") : null;
          dialog?.querySelector<HTMLButtonElement>("[data-editor-save]")?.click();
        }
        return;
      }
      const command = commands.find((entry) => entry.keys && entry.keys === chord);
      if (!command && chord !== "Ctrl+Shift+P") return;
      event.preventDefault();
      event.stopPropagation();
      if (!command) show("commands");
      else if (!command.disabled) command.run();
    }
    window.addEventListener("keydown", shortcut, true);
    return () => window.removeEventListener("keydown", shortcut, true);
  });

  const menuIndex = tabs.findIndex((t) => t.path === menu);
  const closeOptions: [string, string[]][] = menu
    ? [
        ["关闭标签", [menu]],
        ["关闭其他标签", tabs.filter((t) => t.path !== menu).map((t) => t.path)],
        ["关闭右侧标签", tabs.slice(menuIndex + 1).map((t) => t.path)],
        ["关闭全部标签", tabs.map((t) => t.path)],
      ]
    : [];
  const paths = useProjectStore((s) => s.paths);
  const filter = query.trim().toLowerCase();
  const hits = useMemo(
    () => (picker === "files" ? quickSearch(directory, snapshot, query.trim(), scope) : []),
    [picker, directory, snapshot, query, scope],
  );
  const choices: { name: string; detail: string; badge?: string; run: () => void }[] =
    picker === "commands"
      ? commands
          .filter((c) => !c.disabled && (c.name + c.keys).toLowerCase().includes(filter))
          .map((c) => ({ name: c.name, detail: c.keys, run: c.run }))
      : picker === "definition"
        ? Array.from(references.nodes.values())
            .filter((n) => n.path && (n.id + " " + n.path).toLowerCase().includes(filter))
            .map((n) => ({
              name: n.id,
              detail: n.path!,
              run: () => definition(n.path!, n.pointer),
            }))
        : picker === "files"
          ? hits.map(({ name, detail, badge, target }) => ({
              name,
              detail,
              badge,
              run: () => {
                if (target.kind === "module") navigate(target.id);
                else if (target.kind === "file") open(target.path);
                else if (target.kind === "text")
                  locate(target.path, { start: target.start, end: target.end });
                else if (scope === "全部") {
                  setPicker("files");
                  setScope("内容");
                  setIndex(0);
                  input.current?.focus();
                } else show("search", query);
              },
            }))
          : [];
  function choose(i: number) {
    const option = choices[i];
    if (!option) return;
    setPicker(null);
    option.run();
  }
  return (
    <>
      {tabs.length > 0 && (
        <div className="flex min-w-0 shrink-0 items-center border-b border-ink/8 bg-zinc-900/60 px-1">
          <button
            type="button"
            title="后退 (Alt+←)"
            aria-label="上一个编辑位置"
            className={tool}
            disabled={!controller.back}
            onClick={() => travel(-1)}
          >
            <ArrowLeft size={15} />
          </button>
          <button
            type="button"
            title="前进 (Alt+→)"
            aria-label="下一个编辑位置"
            className={tool}
            disabled={!controller.forward}
            onClick={() => travel(1)}
          >
            <ArrowRight size={15} />
          </button>
          <nav aria-label="打开的文件" className="mx-1 flex min-w-0 flex-1 overflow-x-auto">
            {tabs.map((tab) => {
              const path = tab.path;
              const name = baseName(path);
              const selected = path === current;
              const module = modules.find((m) => m.id === tab.id);
              const Icon = tab.section === "code" || !module ? FileCode2 : module.icon;
              const error = validation.issues.some(
                (i) => i.path === path && i.severity === "error",
              );
              return (
                <div
                  key={path}
                  ref={selected ? active : undefined}
                  draggable
                  onDragStart={(e) => {
                    dragging.current = path;
                    e.dataTransfer.effectAllowed = "move";
                  }}
                  onDragOver={(e) => {
                    if (dragging.current) e.preventDefault();
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    controller.move(dragging.current, path);
                  }}
                  onDragEnd={() => {
                    dragging.current = "";
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setMenu(path);
                  }}
                  onMouseDown={(e) => {
                    if (e.button === 1) e.preventDefault();
                  }}
                  onAuxClick={(e) => {
                    if (e.button === 1) close([path]);
                  }}
                  className={
                    "flex shrink-0 items-center border-r border-ink/8 " +
                    (selected
                      ? "bg-emerald-400/10 text-emerald-300 shadow-[inset_0_2px_var(--color-emerald-400)]"
                      : "text-zinc-400 hover:bg-ink/5")
                  }
                >
                  <button
                    type="button"
                    title={path}
                    aria-current={selected ? "page" : undefined}
                    className="flex h-8.5 items-center gap-1.5 pl-3 pr-1 text-xs"
                    onClick={() => controller.activate(tab)}
                  >
                    <Icon size={14} />
                    <span className={"max-w-36 truncate " + (error ? "text-red-300" : "")}>
                      {name}
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-label={"关闭 " + path}
                    title="关闭标签"
                    className="mx-1 grid size-6 place-items-center rounded hover:bg-ink/10"
                    onClick={() => close([path])}
                  >
                    <X size={13} />
                  </button>
                </div>
              );
            })}
          </nav>
          {current && !inline && (
            <button
              type="button"
              className={tool}
              title="关联资源"
              aria-label="关联资源"
              onClick={() => setRelated(true)}
            >
              <Link2 size={15} />
              <span className="hidden sm:inline">关联资源</span>
            </button>
          )}
          <button
            type="button"
            className={tool}
            title="命令面板 (Ctrl+Shift+P)"
            aria-label="命令面板"
            onClick={() => show("commands")}
          >
            <Command size={15} />
          </button>
        </div>
      )}
      {inline && (
        <div className="flex min-w-0 shrink-0 items-center gap-1 border-b border-ink/8 px-2 py-1">
          <button
            type="button"
            className="action min-h-7 shrink-0 px-2 text-xs text-emerald-300"
            onClick={() => setRelated(true)}
          >
            <Link2 size={14} /> 全部关联
          </button>
          <div className="flex min-w-0 items-center gap-1 overflow-x-auto">
            {shortcuts.map((path) => {
              const entry = modules.find((m) => m.id !== "references" && m.matches(path))!;
              const Icon = entry.icon;
              const role = file?.uses.get(path) ?? file?.users.get(path);
              const resource = snapshot.files[path];
              return (
                <button
                  key={path}
                  type="button"
                  title={role + " · " + entry.label + " · " + path}
                  className="action ghost-outline min-h-7 shrink-0 gap-1 px-2 text-xs"
                  onClick={() => open(path)}
                >
                  {resource?.kind === "binary" && /\.png$/i.test(path) ? (
                    <img
                      alt=""
                      className="size-4 object-contain [image-rendering:pixelated]"
                      src={"data:image/png;base64," + resource.base64}
                    />
                  ) : (
                    <Icon size={13} />
                  )}
                  <span className="max-w-36 truncate">{directory.get(path)?.title}</span>
                </button>
              );
            })}
            {!shortcuts.length && (
              <span className="truncate text-xs text-zinc-400">
                {ready ? "暂无项目内关联资源" : "关联分析尚未完成"}
              </span>
            )}
          </div>
        </div>
      )}
      {related && current && (
        <RelatedResources
          path={current}
          directory={directory}
          open={open}
          navigate={navigate}
          close={() => setRelated(false)}
        />
      )}
      {menu && menuIndex >= 0 && (
        <Panel title="标签操作" layout="confirm" onClose={() => setMenu(null)}>
          <div className="grid gap-1 p-3">
            <code className="break-all p-2 text-xs text-zinc-400">{menu}</code>
            {closeOptions.map(([label, group]) => (
              <button
                key={label}
                type="button"
                className="action justify-start"
                disabled={!group.length}
                onClick={() => {
                  setMenu(null);
                  close(group);
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </Panel>
      )}
      {picker === "rename" && current && (
        <FileDialog
          request={{ action: "rename", path: current }}
          folders={folderPaths(paths, ["BP", "RP"])}
          resourcesOnly={false}
          onClose={() => setPicker(null)}
          onDone={(result) => {
            const next = result.open!;
            session.remap(result.mapPath);
            applySnapshot(result.snapshot, next);
            const tab = tabs.find((t) => t.path === current);
            if (!modules.some((m) => m.id === tab?.id && m.matches(next)))
              navigate("files", "edit");
            setPicker(null);
          }}
        />
      )}
      {picker && picker !== "rename" && (
        <Panel layout="picker" title={titles[picker]} onClose={() => setPicker(null)}>
          <input
            ref={input}
            type="search"
            className="control m-3 shrink-0"
            aria-label={titles[picker]}
            placeholder={
              picker === "search"
                ? "搜索项目内的文本…"
                : picker === "commands"
                  ? "输入命令名称或快捷键…"
                  : picker === "files"
                    ? "搜索中文名、资源 ID、路径、模块或文件内容…"
                    : "输入文件名、路径或资源 ID…"
            }
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setIndex(0);
            }}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing || !choices.length) return;
              if (e.key === "Enter") choose(index);
              else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                setIndex(
                  (index + (e.key === "ArrowDown" ? 1 : -1) + choices.length) % choices.length,
                );
              }
            }}
          />
          {picker === "files" && (
            <div className="flex shrink-0 items-center gap-1 px-3 pb-2">
              {scopes.map((value) => (
                <button
                  type="button"
                  key={value}
                  className="action min-h-8 px-2.5 text-xs"
                  aria-pressed={scope === value}
                  onClick={() => {
                    setScope(value);
                    setIndex(0);
                    input.current?.focus();
                  }}
                >
                  {value}
                </button>
              ))}
              <span className="ml-auto text-xs text-zinc-400">{choices.length} 项</span>
            </div>
          )}
          {picker === "search" ? (
            query.trim() && (
              <FileSearchResults paths={paths} query={query.trim()} onSelect={locate} />
            )
          ) : (
            <div ref={results} className="min-h-0 flex-1 overflow-auto px-3 pb-3">
              {choices.map((choice, i) => (
                <button
                  type="button"
                  key={i}
                  className={
                    "flex w-full items-center justify-between gap-3 rounded-lg p-3 text-left hover:bg-ink/7 " +
                    (i === index ? "bg-emerald-400/10 text-emerald-300" : "")
                  }
                  onClick={() => choose(i)}
                >
                  {choice.badge && (
                    <span className="chip max-w-[30%] shrink-0 truncate">{choice.badge}</span>
                  )}
                  <span className="min-w-0 flex-1 truncate" title={choice.name}>
                    {choice.name}
                  </span>
                  <span
                    className="max-w-[45%] truncate text-xs text-zinc-400"
                    title={choice.detail}
                  >
                    {choice.detail}
                  </span>
                </button>
              ))}
              {!choices.length && (
                <p className="p-3 text-zinc-400">
                  {picker === "files" && scope === "内容" && !filter
                    ? "输入要搜索的文件内容"
                    : "没有匹配的结果"}
                </p>
              )}
            </div>
          )}
        </Panel>
      )}
    </>
  );
}
