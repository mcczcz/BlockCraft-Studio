import {
  createContext,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { EditorOutline } from "./EditorOutline.js";
import "./editorLayout.css";
import type { OnMount } from "@monaco-editor/react";
import { useProjectStore } from "../store/projectStore.js";
import { modules, type Navigate, type Section, type WorkspaceId } from "../workspace.js";

type Editor = Parameters<OnMount>[0];
type View = {
  code?: ReturnType<Editor["saveViewState"]>;
  text?: { start: number; end: number; top: number; left: number };
  visual?: { top: number; expanded: string[] };
};
export type EditorTab = { path: string; id: WorkspaceId; section: "edit" | "code" };
type MapPath = (path: string) => string | null;
export const EditorSession = createContext<{
  views: Map<string, View>;
  cursor: { current: (() => string) | null };
  remap: (map: MapPath) => void;
} | null>(null);

export function EditorScroll({ path, children, outline = true }: { path: string; children: ReactNode; outline?: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  const session = useContext(EditorSession);
  useLayoutEffect(() => {
    const el = root.current;
    if (!el || !session) return;
    const view = session.views.get(path) ?? {};
    session.views.set(path, view);
    const sections = () => Array.from(el.querySelectorAll("details"));
    const key = (section: HTMLDetailsElement, index: number) =>
      section.dataset.component ?? String(index);
    if (view.visual) {
      sections().forEach((section, index) => {
        section.open = view.visual!.expanded.includes(key(section, index));
      });
      el.scrollTop = view.visual.top;
    }
    return () => {
      const expanded = sections().flatMap((d, i) => (d.open ? [key(d, i)] : []));
      view.visual = { top: el.scrollTop, expanded };
    };
  }, [path, session]);
  return (
    <div className="editor-host">
      <div className="editor-layout">
        {outline && <EditorOutline key={path} target={root} />}
        <div ref={root} className="editor-canvas h-full overflow-y-auto">
          {children}
        </div>
      </div>
    </div>
  );
}

function valid(tab: EditorTab) {
  return (
    (tab.section === "edit" || tab.section === "code") &&
    modules.some((m) => m.id === tab.id && m.id !== "references" && m.matches(tab.path))
  );
}

function readTabs(key: string): EditorTab[] {
  try {
    return JSON.parse(sessionStorage.getItem(key) ?? "[]").filter(valid);
  } catch {
    return [];
  }
}

export function useEditorTabs(id: WorkspaceId, section: Section, navigate: Navigate) {
  const user = useProjectStore((s) => s.user);
  const projectId = useProjectStore((s) => s.projectId);
  const selectedPath = useProjectStore((s) => s.selectedPath);
  const paths = useProjectStore((s) => s.paths);
  const files = useMemo(() => new Set(paths), [paths]);
  const selectFile = useProjectStore((s) => s.selectFile);
  const key = "studio-tabs:" + (user?.id ?? "guest") + ":" + projectId;
  const [state, setState] = useState(() => ({
    key,
    tabs: readTabs(key),
    trail: [] as string[],
    index: -1,
  }));
  if (state.key !== key) setState({ key, tabs: readTabs(key), trail: [], index: -1 });
  const { tabs, trail, index } = state;
  const session = useMemo(() => {
    const views = new Map<string, View>();
    return {
      views,
      cursor: { current: null as (() => string) | null },
      remap(map: MapPath) {
        for (const [path, view] of views) {
          const next = map(path);
          if (next === path) continue;
          views.delete(path);
          if (next) views.set(next, view);
        }
        setState((s) => ({
          ...s,
          tabs: s.tabs.flatMap((tab): EditorTab[] => {
            const path = map(tab.path);
            if (!path) return [];
            const next = { ...tab, path };
            return [valid(next) ? next : { path, id: "files", section: "edit" }];
          }),
          trail: s.trail.map((p) => map(p) ?? ""),
        }));
      },
    };
  }, [key]);
  const current =
    selectedPath &&
    files.has(selectedPath) &&
    (section === "edit" || section === "code") &&
    valid({ id, section, path: selectedPath })
      ? selectedPath
      : null;

  // All entry points (including validation, references and undo) share the same selection.
  useLayoutEffect(() => {
    setState((s) => {
      let next = s.tabs.filter((t) => files.has(t.path));
      let history = s.trail;
      let position = s.index;
      if (current && (section === "edit" || section === "code")) {
        const tab: EditorTab = { path: current, id, section };
        const found = next.findIndex((t) => t.path === current);
        if (found < 0) next.push(tab);
        else if (next[found]?.id !== id || next[found]?.section !== section) next[found] = tab;
        if (history[position] !== current) {
          history = [...history.slice(0, position + 1), current].slice(-100);
          position = history.length - 1;
        }
      }
      if (s.tabs.length === next.length && next.every((t, i) => t === s.tabs[i])) next = s.tabs;
      return next === s.tabs && history === s.trail
        ? s
        : { ...s, tabs: next, trail: history, index: position };
    });
  }, [current, id, section, files, key]);

  useLayoutEffect(() => {
    for (const p of session.views.keys()) {
      if (!tabs.some((t) => t.path === p) && p !== current) session.views.delete(p);
    }
    try {
      sessionStorage.setItem(key, JSON.stringify(tabs));
    } catch {
      // Tabs still work in memory when browser storage is unavailable.
    }
  }, [tabs, key, session, current]);

  function activate(tab: EditorTab) {
    selectFile(tab.path);
    navigate(tab.id, tab.section);
  }
  function open(path: string) {
    const existing = tabs.find((t) => t.path === path);
    if (existing) return activate(existing);
    const editor = modules.find((m) => m.id !== "references" && m.matches(path));
    activate({ path, id: editor?.id ?? "files", section: "edit" });
  }
  function close(paths: string[]) {
    const keep = tabs.filter((t) => !paths.includes(t.path));
    setState((s) => ({ ...s, tabs: keep }));
    if (current && paths.includes(current)) {
      const i = tabs.findIndex((t) => t.path === current);
      const next = keep[Math.min(i, keep.length - 1)];
      if (next) activate(next);
      else navigate("overview");
    }
  }
  function destination(direction: number) {
    for (
      let i = index + (!current && direction < 0 ? 0 : direction);
      i >= 0 && i < trail.length;
      i += direction
    ) {
      const tab = tabs.find((t) => t.path === trail[i] && t.path !== current);
      if (tab) return { tab, index: i };
    }
  }
  function travel(direction: number) {
    const target = destination(direction);
    if (!target) return;
    setState((s) => ({ ...s, index: target.index }));
    activate(target.tab);
  }
  function cycle(direction: number) {
    const i = tabs.findIndex((t) => t.path === current);
    const next = tabs[((i < 0 && direction < 0 ? 0 : i) + direction + tabs.length) % tabs.length];
    if (next) activate(next);
  }
  function move(path: string, target: string) {
    const next = [...tabs];
    const from = next.findIndex((t) => t.path === path);
    const to = next.findIndex((t) => t.path === target);
    if (from < 0 || to < 0 || from === to) return;
    next.splice(to, 0, ...next.splice(from, 1));
    setState((s) => ({ ...s, tabs: next }));
  }
  return {
    tabs,
    current,
    open,
    activate,
    close,
    travel,
    cycle,
    move,
    session,
    back: !!destination(-1),
    forward: !!destination(1),
  };
}

export type TabController = ReturnType<typeof useEditorTabs>;
