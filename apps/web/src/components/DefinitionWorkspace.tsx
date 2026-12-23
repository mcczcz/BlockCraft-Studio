import { VirtualFileSystem } from "@mc-studio/bedrock";
import { ArrowLeft, Code2, Plus, Search, SlidersHorizontal, Trash2 } from "lucide-react";
import { type ReactElement, useState } from "react";
import { EditorScroll } from "./editorTabs.js";
import { useProjectStore } from "../store/projectStore.js";
import type { WorkspaceProps } from "../workspace.js";
import { BlockGuiEditor } from "./BlockGuiEditor.js";
import { CreateDefinition } from "./DefinitionForm.js";
import { CreateEntity, EntityGuiEditor } from "./EntityGuiEditor.js";
import { entityFiles, entityInfo } from "./entity.js";
import { CreateFeature, FeatureGuiEditor } from "./FeatureGuiEditor.js";
import { featureFiles, featureInfo } from "./feature.js";
import { FileContent } from "./FileContent.js";
import { LootGuiEditor } from "./LootGuiEditor.js";
import { EditorAI } from "./assistant/EditorAI.js";
import {
  blockInfo,
  editable,
  linkedBlocks,
  readJson,
  rows,
  str,
  translation,
  type Row,
} from "./blockLoot.js";

export function DefinitionWorkspace({
  module,
  paths,
  section,
  navigate,
}: WorkspaceProps): ReactElement {
  const { selectedPath, snapshot, selectFile, updateTextFile, applySnapshot, references } =
    useProjectStore();
  const [search, setSearch] = useState("");
  const { id, label, icon: Icon } = module;
  const entity = id === "entities" || id === "spawn_rules";
  const feature = id === "features" || id === "feature_rules";
  if (!entity && !feature && id !== "blocks" && id !== "loot_tables") throw new Error("未知编辑器");
  const block = id === "blocks";
  const library = label + "库";
  const path =
    selectedPath && module.matches(selectedPath) && snapshot.files[selectedPath]
      ? selectedPath
      : "";
  function open(target: string, code = false) {
    selectFile(target);
    navigate(id, code ? "code" : "edit");
  }
  const info = (file: string) => {
    const doc = readJson(snapshot, file);
    if (entity || feature) {
      const { identifier, detail, valid } = feature ? featureInfo(doc, id) : entityInfo(doc, id);
      return {
        file,
        doc,
        title: identifier || file.split("/").pop()!,
        detail,
        valid,
        keywords: [identifier, file, detail].join(" ").toLowerCase(),
      };
    }
    const { identifier, key, components } = blockInfo(doc ?? {});
    const title =
      (block && identifier && (translation(snapshot, "zh_CN", key).value || identifier)) ||
      file
        .split("/")
        .pop()!
        .replace(/\.json$/i, "");
    const pools = rows(doc?.pools) ? doc.pools : [];
    const drops = pools.flatMap((pool) =>
      rows(pool.entries) ? pool.entries.map((entry) => str(entry.name) || str(entry.type)) : [],
    );
    const detail = block
      ? identifier + " · " + Object.keys(components).length + " 个组件"
      : pools.length + " 个奖池 · " + drops.length + " 个条目";
    return {
      file,
      doc,
      title,
      detail,
      valid: editable(doc, id),
      keywords: [title, file, detail, components["minecraft:loot"], ...drops]
        .join(" ")
        .toLowerCase(),
    };
  };
  if (!path || section === "list" || section === "create") {
    const createProps = {
      onClose: () => navigate(id),
      onCreated: (file: string) => {
        setSearch("");
        open(file);
      },
    };
    const entries = paths
      .map(info)
      .filter((entry) => entry.keywords.includes(search.trim().toLowerCase()));
    return (
      <div className="min-w-0 flex-1 overflow-y-auto">
        <div className="page space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold sm:text-2xl">{library}</h1>
            {paths.length > 0 && <span className="text-xs text-zinc-400">{paths.length} 个</span>}
            <button
              type="button"
              className="action primary ml-auto"
              onClick={() => navigate(id, "create")}
            >
              <Plus size={17} />
              新建{label}
            </button>
          </div>
          {paths.length > 0 && (
            <div className="relative">
              <Search
                size={16}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400"
              />
              <input
                type="search"
                className="control w-full bg-zinc-900 pl-9"
                aria-label={"搜索" + label}
                placeholder={id === "loot_tables" ? "搜索文件名或掉落物 ID" : "搜索名称、ID 或路径"}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          )}
          {!entries.length && (
            <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-ink/10 py-20 text-zinc-400">
              <Icon size={36} />
              {paths.length
                ? "没有匹配结果"
                : "还没有" + label + "，点击「新建" + label + "」开始。"}
            </div>
          )}
          <div className="grid gap-3 xl:grid-cols-2">
            {entries.map(({ file, title, valid, detail }) => (
              <div key={file} className="surface surface-interactive flex items-center gap-2">
                <button
                  type="button"
                  className="flex min-w-0 flex-1 items-center gap-3 text-left"
                  onClick={() => open(file, !valid)}
                >
                  <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-emerald-400/10 text-emerald-300">
                    <Icon size={25} />
                  </span>
                  <span className="min-w-0 space-y-1">
                    <strong className="block truncate font-medium">{title}</strong>
                    <span
                      className={
                        "block truncate text-xs " + (valid ? "text-zinc-300" : "text-amber-300")
                      }
                    >
                      {valid ? detail : "请使用 JSON 编辑"}
                    </span>
                    <code className="block truncate text-xs text-zinc-400" title={file}>
                      {file}
                    </code>
                  </span>
                </button>
                <button
                  type="button"
                  className="action px-2"
                  aria-label={"编辑 JSON " + file}
                  title="编辑 JSON"
                  onClick={() => open(file, true)}
                >
                  <Code2 size={17} />
                </button>
              </div>
            ))}
          </div>
        </div>
        {section === "create" &&
          (feature ? (
            <CreateFeature kind={id} {...createProps} />
          ) : entity ? (
            <CreateEntity kind={id} {...createProps} />
          ) : (
            <CreateDefinition kind={id} {...createProps} />
          ))}
      </div>
    );
  }
  const gui = section === "edit";
  const { doc, valid, title } = info(path);
  function remove() {
    const links = feature
      ? id === "features"
        ? featureFiles(snapshot).filter((entry) => entry.targets.includes(title)).length
        : 0
      : entity
        ? entityFiles(snapshot, id === "entities" ? "spawn_rules" : "entities").filter(
            (entry) => entry.identifier === title,
          ).length
        : block
          ? (references.byPath.get(path)?.[0]?.incoming.length ?? 0)
          : linkedBlocks(snapshot, path).length;
    if (
      !window.confirm(
        "确定删除 " +
          path +
          " 吗？只删除当前文件。" +
          (links ? "\n有 " + links + " 处引用可能失效。" : ""),
      )
    )
      return;
    const vfs = VirtualFileSystem.fromSnapshot(snapshot);
    vfs.delete(path);
    applySnapshot(vfs.toSnapshot());
    navigate(id);
  }
  function save(next: Row) {
    updateTextFile(path, JSON.stringify(next, null, 2) + "\n");
  }
  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <div className="border-b border-ink/8">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-2 px-3 py-2 sm:px-7 sm:py-4 lg:px-10">
          <button
            type="button"
            className="action px-2"
            aria-label={"返回" + library}
            onClick={() => navigate(id)}
          >
            <ArrowLeft size={18} />
            <span className="hidden sm:inline">{library}</span>
          </button>
          <div className="min-w-0 flex-1 sm:border-l sm:border-ink/8 sm:pl-5">
            <h1 className="truncate font-semibold sm:text-lg">{title}</h1>
            <code className="block truncate text-xs text-zinc-400" title={path}>
              {path}
            </code>
          </div>
          <div className="order-last flex w-full gap-1 rounded-xl bg-zinc-900 p-1 sm:order-none sm:w-auto">
            <button
              type="button"
              aria-pressed={gui}
              className="action flex-1"
              onClick={() => navigate(id, "edit")}
            >
              <SlidersHorizontal size={16} />
              可视化
            </button>
            <button
              type="button"
              aria-pressed={!gui}
              className="action flex-1"
              onClick={() => navigate(id, "code")}
            >
              <Code2 size={16} />
              JSON
            </button>
          </div>
          <EditorAI kind={entity || feature ? "file" : block ? "block" : "loot"} path={path} />
          <button
            type="button"
            className="action danger"
            aria-label={"删除" + label}
            onClick={remove}
          >
            <Trash2 size={16} />
          </button>
        </div>
      </div>
      <div className="min-h-0 flex-1" key={path}>
        {!gui ? (
          <FileContent />
        ) : !valid || !doc ? (
          <div className="flex h-full flex-col items-center justify-center gap-4 p-5 text-center text-sm">
            <p className="text-amber-300">
              {!doc
                ? "无法解析 JSON。"
                : feature
                  ? "请检查地物类型、description.identifier 和生成条件结构。"
                  : entity
                    ? `请检查 ${entityInfo(doc, id).root} 的标识符和${id === "entities" ? "组件" : "生成条件"}结构。`
                    : block
                      ? "请检查 minecraft:block 的标识符和组件结构。"
                      : "请检查 pools 数组和各奖池的 entries 数组。"}
            </p>
            <button
              type="button"
              className="action ghost-outline"
              onClick={() => navigate(id, "code")}
            >
              <Code2 size={16} />
              切换到 JSON 修复
            </button>
          </div>
        ) : (
          <EditorScroll path={path}>
            {feature ? (
              <FeatureGuiEditor kind={id} doc={doc} path={path} save={save} navigate={navigate} />
            ) : entity ? (
              <EntityGuiEditor kind={id} doc={doc} path={path} save={save} navigate={navigate} />
            ) : block ? (
              <BlockGuiEditor doc={doc} path={path} save={save} navigate={navigate} />
            ) : (
              <LootGuiEditor doc={doc} path={path} save={save} navigate={navigate} />
            )}
          </EditorScroll>
        )}
      </div>
    </div>
  );
}
