import { AnalysisNotice } from "./AnalysisNotice.js";
import { readRecipe } from "@mc-studio/bedrock";
import { BookOpen, Box, Search } from "lucide-react";
import { useState, useEffect, useMemo } from "react";
import { useProjectStore } from "../store/projectStore.js";
import { addTemplate, hasVanillaDefinitions, templates, useVanilla, vanillaSource, type Template, type PackKind } from "../vanilla.js";
import { labels, type LibraryId } from "./resourceImpact.js";
import { blockInfo, editable, isRow, readJson } from "./blockLoot.js";
import { entityInfo } from "./entity.js";
import { tradeTiers } from "./trade.js";
import { packInfo } from "./packDefinitions.js";
import { Panel } from "./Panel.js";

interface Props {
  kind: PackKind;
  onOpen?: (path: string, mode: "gui" | "code") => void;
  onDraft?: (entry: Template) => void;
}
type OpenTemplate = NonNullable<Props["onOpen"]>;

export function DefinitionTemplates({ kind, onOpen }: { kind: LibraryId; onOpen: OpenTemplate }) {
  return hasVanillaDefinitions(kind) ? <VanillaButton kind={kind} onOpen={onOpen} /> : null;
}

function supportsForm(kind: PackKind, path: string, data: unknown) {
  if (!hasVanillaDefinitions(kind)) return true;
  const doc = isRow(data) ? data : undefined;
  if (kind === "blocks" || kind === "loot_tables") return editable(doc, kind);
  if (kind === "entities" || kind === "spawn_rules") return entityInfo(doc, kind).valid;
  if (kind === "trading") return !!tradeTiers(doc);
  return packInfo(path, Array.isArray(data) ? { __array: data } : doc, kind).valid;
}
export function VanillaButton(props: Props) {
  const [show, setShow] = useState(false);
  return (
    <>
      <button
        type="button"
        className="action ghost-outline shrink-0 px-2 text-xs sm:text-sm"
        onClick={() => setShow(true)}
      >
        <BookOpen size={16} />
        原版模板包
      </button>
      {show && <VanillaPicker {...props} close={() => setShow(false)} />}
    </>
  );
}
function VanillaPicker({ kind, onOpen, onDraft, close }: Props & { close: () => void }) {
  const definition = hasVanillaDefinitions(kind);
  const { assets, error } = useVanilla(!definition);
  const [list, setList] = useState<Template[]>();
  const [query, setQuery] = useState("");
  const [type, setType] = useState("");
  const [limit, setLimit] = useState(48);
  const [selected, setSelected] = useState<Template>();
  const [problem, setProblem] = useState("");
  const snapshot = useProjectStore((s) => s.snapshot);
  const namespace = useProjectStore((s) => s.namespace);
  const references = useProjectStore((s) => s.references);
  const ready = useProjectStore((s) => s.analysisStatus === "ready");
  const selectFile = useProjectStore((s) => s.selectFile);
  const applySnapshot = useProjectStore((s) => s.applySnapshot);
  useEffect(() => {
    if (!definition && !assets) return;
    let live = true;
    templates(kind, assets).then(
      (rows) => {
        if (live) setList(rows);
      },
      () => {
        if (live) setProblem("模板读取失败，请重新打开。");
      },
    );
    return () => {
      live = false;
    };
  }, [kind, assets, definition]);
  const types = useMemo(() => [...new Set(list?.map((t) => t.type))], [list]);
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (
      list?.filter(
        (t) =>
          (!type || type === t.type) &&
          [t.name, t.id, t.path, t.keywords].some((s) => s?.toLowerCase().includes(q)),
      ) ?? []
    );
  }, [query, type, list]);
  const current = selected ?? visible[0];
  const analyzing = !ready && !onDraft && (kind === "items" || kind === "recipes");
  const existing = useMemo(() => {
    if (!current) return;
    if (kind === "items" || kind === "recipes") {
      return Array.from(references.nodes.values()).find(
        (r) => r.kind === (kind === "items" ? "item" : "recipe") && r.id === current.id && r.path,
      )?.path;
    }
    const paths = Object.keys(snapshot.files);
    const target = current.path.toLowerCase();
    const match = paths.find((path) => path.toLowerCase() === target);
    if (match || (kind !== "entities" && kind !== "spawn_rules" && kind !== "blocks")) return match;
    return paths.find((path) => {
      if (!path.toLowerCase().startsWith("bp/" + kind + "/")) return false;
      const doc = readJson(snapshot, path);
      const info = kind === "blocks" ? blockInfo(doc ?? {}) : entityInfo(doc, kind);
      return info.identifier === current.id;
    });
  }, [current, kind, snapshot, references]);
  const raw = useMemo(() => current?.doc ? JSON.stringify(current.doc, null, 2) : "", [current]);
  let mode: "gui" | "code" = current && !supportsForm(kind, current.path, current.doc) ? "code" : "gui";
  if (kind === "recipes" && raw) {
    try {
      readRecipe(raw);
    } catch {
      mode = "code";
    }
  }
  function choose() {
    if (!current) return;
    try {
      if (onDraft) {
        onDraft(current);
        close();
        return;
      }
      const path = existing ?? current.path;
      if (!existing) applySnapshot(addTemplate(snapshot, current, assets, namespace));
      selectFile(path);
      close();
      onOpen?.(path, mode);
    } catch (e) {
      setProblem(e instanceof Error ? e.message : String(e));
    }
  }
  const preview = current && assets?.textures[current.texture];
  const label = labels[kind];
  return (
    <Panel
      title={"原版模板包 · " + label}
      layout="picker"
      onClose={close}
    >
      <div className="flex gap-2 p-3">
        <label className="relative min-w-0 flex-1">
          <Search size={16} className="absolute left-3 top-3 text-zinc-400" />
          <input
            className="control w-full pl-9"
            type="search"
            placeholder="搜索名称、ID 或文件路径"
            aria-label="搜索原版模板"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelected(undefined);
              setLimit(48);
              setProblem("");
            }}
          />
        </label>
        {types.length > 1 && (
          <select
            aria-label="模板分类"
            className="control max-w-[40%]"
            value={type}
            onChange={(e) => {
              setType(e.target.value);
              setSelected(undefined);
              setLimit(48);
              setProblem("");
            }}
          >
            <option value="">全部{label}</option>
            {types.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        )}
      </div>
      <div className="grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)_minmax(0,0.8fr)] sm:grid-cols-[43%_57%] sm:grid-rows-1">
        <div key={query + type} className="min-h-0 overflow-y-auto px-3 pb-3">
          <p className="mb-2 text-xs text-zinc-400">
            {error
              ? "无法读取内置贴图。"
              : !list
                ? "正在读取模板…"
                : visible.length
                  ? visible.length + " 项"
                  : "没有匹配的模板"}
          </p>
          {visible.slice(0, limit).map((entry) => (
            <button
              key={entry.path}
              type="button"
              aria-pressed={current === entry}
              onClick={() => {
                setSelected(entry);
                setProblem("");
              }}
              className="flex w-full items-center gap-2 rounded-lg border border-transparent p-2 text-left hover:bg-ink/5 aria-pressed:border-emerald-400/30 aria-pressed:bg-emerald-400/10"
            >
              <span className="grid size-10 shrink-0 place-items-center rounded bg-zinc-800">
                {assets?.textures[entry.texture] ? (
                  <img
                    loading="lazy"
                    src={"data:image/png;base64," + assets.textures[entry.texture]}
                    alt=""
                    className="size-8 object-contain [image-rendering:pixelated]"
                  />
                ) : (
                  <Box size={18} />
                )}
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm">{entry.name}</span>
                <code className="block truncate text-[11px] text-zinc-400">{entry.id}</code>
              </span>
            </button>
          ))}
          {limit < visible.length && (
            <button type="button" className="action w-full" onClick={() => setLimit(limit + 48)}>
              显示更多
            </button>
          )}
        </div>
        {current && (
          <div className="flex min-h-0 min-w-0 flex-col gap-2 border-ink/10 bg-zinc-950/50 p-3 max-sm:border-t sm:border-l">
            <div className="flex items-center gap-2">
              <strong className="truncate">{current.name}</strong>
              <span className="chip shrink-0">{current.type}</span>
              {isRow(current.doc) && typeof current.doc.format_version === "string" && (
                <span className="chip shrink-0">格式 {current.doc.format_version}</span>
              )}
            </div>
            <code className="break-all text-xs text-zinc-400">{current.path}</code>
            {raw ? (
              <pre
                className="min-h-0 flex-1 overflow-auto rounded-lg bg-zinc-950 p-3 text-xs leading-relaxed"
                key={current.path}
              >
                {raw}
              </pre>
            ) : (
              <div className="alpha-board grid min-h-0 flex-1 place-items-center overflow-hidden rounded-lg">
                <img
                  className="size-full min-h-0 object-contain p-3 [image-rendering:pixelated]"
                  alt={current.name}
                  src={"data:image/png;base64," + preview}
                />
              </div>
            )}
          </div>
        )}
      </div>
      <div className="space-y-2 border-t border-ink/10 p-3">
        {(problem || error) && (
          <p role="alert" className="text-xs text-red-300">
            {problem || "原版模板包加载失败，请重新打开。"}
          </p>
        )}
        <p className="text-xs leading-relaxed text-zinc-400">
          {existing && !onDraft
            ? "将打开已有文件 " + existing + "，保留当前修改。"
            : definition
              ? "仅加入所选文件，保留原版路径和标识符。" +
                (mode === "code" ? "此格式请使用 JSON 编辑。" : "可在项目中撤销。")
            : onDraft
              ? mode === "code"
                ? "此配方包含特殊材料或当前表单不支持的配方结构，请从合成配方页的原版模板包加入并用 JSON 编辑。"
                : "载入后可修改材料和产物，保存时写入项目。"
              : kind === "textures"
                ? "按原版路径加入 PNG，保存修改后可替换对应贴图。"
                : kind === "items"
                  ? "保留原版 ID 和格式，带入对应贴图和名称。部分内置物品的行为由游戏控制。"
                  : "保留原始 ID 和解锁条件，加入当前项目后可撤销。"}
        </p>
        <div className="flex items-center justify-between gap-2">
          <a
            href={"https://github.com/Mojang/bedrock-samples/tree/" + vanillaSource.tag}
            target="_blank"
            rel="noreferrer"
            className="text-xs text-zinc-400 underline"
          >
            Mojang 样例来源 · {vanillaSource.directory}
          </a>
          {analyzing && <AnalysisNotice />}
          <button
            type="button"
            className="action primary"
            disabled={analyzing || !current || (!!onDraft && mode === "code")}
            onClick={choose}
          >
            {onDraft
              ? "载入配方"
              : existing
                ? "打开已有文件"
                : mode === "code"
                  ? "加入并编辑 JSON"
                  : "加入并编辑"}
          </button>
        </div>
      </div>
    </Panel>
  );
}
