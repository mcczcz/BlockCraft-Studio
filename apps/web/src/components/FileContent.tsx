import { useShallow } from "zustand/react/shallow";
import type { OnMount } from "@monaco-editor/react";
import { lazy, memo, Suspense, useContext, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { Blocks } from "lucide-react";
import { ScriptBlocks } from "./scripts/ScriptBlocks.js";
import { EditorSession } from "./editorTabs.js";
import { AudioPreview, audioType } from "./AudioPreview.js";
import { useProjectStore } from "../store/projectStore.js";
import { useTheme } from "../theme.js";
import { isScript } from "./scripts/scriptProject.js";
import { SnippetPicker } from "./scripts/SnippetPicker.js";

const Editor = lazy(() => import("./LocalMonaco.js"));
const compactScreen = window.matchMedia("(max-width: 767px)");
function subscribeScreen(listener: () => void) {
  compactScreen.addEventListener("change", listener);
  return () => compactScreen.removeEventListener("change", listener);
}

function token(text: string, start: number, end: number) {
  if (start !== end) return text.slice(start, end).trim();
  return (text.slice(0, start).match(/[\w.:/-]+$/)?.[0] ?? "") +
    (text.slice(start).match(/^[\w.:/-]+/)?.[0] ?? "");
}

export const FileContent = memo(function FileContent() {
  const selectedPath = useProjectStore((s) => s.selectedPath);
  const updateTextFile = useProjectStore((s) => s.updateTextFile);
  const focusRange = useProjectStore((s) => s.focusRange);
  const theme = useTheme();
  const compact = useSyncExternalStore(subscribeScreen, () => compactScreen.matches);
  const entry = useProjectStore(
    useShallow((s) => s.selectedPath ? s.snapshot.files[s.selectedPath] : undefined),
  );
  const textarea = useRef<HTMLTextAreaElement>(null);
  const editor = useRef<Parameters<OnMount>[0] | null>(null);
  const session = useContext(EditorSession);
  const [blocksOpen, setBlocksOpen] = useState(false);
  useLayoutEffect(() => {
    if (!session || !selectedPath || entry?.kind !== "text") return;
    const view = session.views.get(selectedPath) ?? {};
    session.views.set(selectedPath, view);
    const input = textarea.current;
    if (input && view.text) {
      input.setSelectionRange(view.text.start, view.text.end);
      input.scrollTop = view.text.top;
      input.scrollLeft = view.text.left;
    } else if (input && isScript(selectedPath)) {
      input.setSelectionRange(input.value.length, input.value.length);
    }
    session.cursor.current = () => {
      if (input) return token(input.value, input.selectionStart, input.selectionEnd);
      const code = editor.current;
      const model = code?.getModel();
      const range = code?.getSelection();
      if (!model || !range) return "";
      return token(model.getValue(), model.getOffsetAt(range.getStartPosition()),
        model.getOffsetAt(range.getEndPosition()));
    };
    return () => {
      session.cursor.current = null;
      if (input) view.text = {
        start: input.selectionStart, end: input.selectionEnd, top: input.scrollTop, left: input.scrollLeft,
      };
      if (editor.current) view.code = editor.current.saveViewState();
    };
  }, [selectedPath, session, compact, entry?.kind]);
  function reveal() {
    const range = useProjectStore.getState().focusRange;
    if (!range) return;
    const input = textarea.current;
    const code = editor.current;
    const model = code?.getModel();
    if (input) {
      input.focus();
      input.setSelectionRange(range.start, range.end);
      const line = input.value.slice(0, range.start).split("\n").length - 1;
      input.scrollTop =
        line * Number.parseFloat(getComputedStyle(input).lineHeight) - input.clientHeight / 2;
    } else if (code && model) {
      const start = model.getPositionAt(range.start);
      const end = model.getPositionAt(range.end);
      code.setSelection({
        startLineNumber: start.lineNumber,
        startColumn: start.column,
        endLineNumber: end.lineNumber,
        endColumn: end.column,
      });
      code.revealLineInCenter(start.lineNumber);
      code.focus();
    } else return;
    useProjectStore.setState({ focusRange: undefined });
  }
  useEffect(() => {
    if (focusRange) reveal();
  }, [focusRange]);
  if (selectedPath && entry?.kind === "text") {
    const content = compact ? (
        <textarea
          ref={textarea}
          aria-label={selectedPath}
          className="block h-full w-full resize-none bg-zinc-950 p-4 font-mono leading-relaxed text-zinc-200"
          spellCheck={false}
          autoCorrect="off"
          autoCapitalize="off"
          value={entry.content}
          onChange={(e) => updateTextFile(selectedPath, e.target.value)}
        />
      ) : (
      <Suspense fallback={<div role="status" className="p-4 text-sm text-zinc-400">正在加载编辑器…</div>}>
        <Editor
          saveViewState={false}
          onMount={(instance) => {
            editor.current = instance;
            const saved = session?.views.get(selectedPath)?.code;
            if (saved) instance.restoreViewState(saved);
            else if (isScript(selectedPath)) {
              const model = instance.getModel();
              if (model) instance.setPosition(model.getPositionAt(model.getValueLength()));
            }
            instance.onDidDispose(() => {
              editor.current = null;
            });
            reveal();
          }}
          theme={theme === "light" ? "light" : "vs-dark"}
          path={selectedPath}
          language={inferLanguage(selectedPath)}
          value={entry.content}
          onChange={(val) => updateTextFile(selectedPath, val ?? "")}
          options={{ minimap: { enabled: false }, fontSize: 14, tabSize: 2, automaticLayout: true }}
        />
      </Suspense>
    );
    if (!isScript(selectedPath)) return content;
    const insert = (header: string, snippet: string, append: boolean) => {
      const input = textarea.current;
      const code = editor.current;
      const model = code?.getModel();
      const text = input?.value ?? model?.getValue() ?? "";
      const cursor = code?.getPosition();
      const at = append ? text.length : input?.selectionStart ??
        (model && cursor ? model.getOffsetAt(cursor) : text.length);
      const before = text.slice(0, at);
      const block = (before && !before.endsWith("\n") ? "\n" : "") + snippet + "\n";
      if (input) {
        updateTextFile(selectedPath, header + before + block + text.slice(at));
        const end = header.length + at + block.length;
        requestAnimationFrame(() => {
          input.focus();
          input.setSelectionRange(end, end);
        });
      } else if (code && model) {
        const edit = (offset: number, value: string) => {
          const { lineNumber, column } = model.getPositionAt(offset);
          return {
            range: { startLineNumber: lineNumber, endLineNumber: lineNumber, startColumn: column, endColumn: column },
            text: value,
          };
        };
        code.pushUndoStop();
        code.executeEdits("sapi", at && header ? [edit(0, header), edit(at, block)] : [edit(at, header + block)]);
        code.pushUndoStop();
        const end = model.getPositionAt(at + (header + block).replaceAll("\n", model.getEOL()).length);
        code.setPosition(end);
        code.revealPositionInCenterIfOutsideViewport(end);
        requestAnimationFrame(() => code.focus());
      }
    };
    return (
      <div className="flex h-full min-h-0 flex-col">
        <div className="flex shrink-0 items-center gap-2 border-b border-ink/8 px-2">
          <SnippetPicker source={entry.content} insert={insert} />
          {!selectedPath.endsWith(".d.ts") && (
            <button type="button" className="action text-sky-300" onClick={() => setBlocksOpen(true)}>
              <Blocks size={16} /> 脚本积木
            </button>
          )}
          {blocksOpen && <ScriptBlocks path={selectedPath} source={entry.content} close={() => setBlocksOpen(false)} />}
          <span className="hidden text-xs text-zinc-400 md:inline">Ctrl + Space 补全 · 悬停查看 API</span>
        </div>
        <div className="min-h-0 flex-1">{content}</div>
      </div>
    );
  }
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 p-4 text-zinc-400">
      {entry?.kind === "binary" && selectedPath && audioType(selectedPath) ? (
        <AudioPreview key={selectedPath} path={selectedPath} />
      ) : entry?.kind === "binary" && selectedPath && /\.png$/i.test(selectedPath) ? (
        <img
          src={"data:image/png;base64," + entry.base64}
          alt={selectedPath}
          className="size-40 border border-ink/8 bg-zinc-900 object-contain [image-rendering:pixelated]"
        />
      ) : selectedPath ? (
        "暂不支持预览此文件"
      ) : (
        "选择文件以查看或编辑"
      )}
    </div>
  );
});

function inferLanguage(path: string): string {
  if (path.endsWith(".json")) return "json";
  if (path.endsWith(".ts")) return "typescript";
  if (path.endsWith(".js")) return "javascript";
  return "plaintext";
}
