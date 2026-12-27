import { Code2, ExternalLink, Maximize2, Plus } from "lucide-react";
import { type ReactElement, useEffect, useState } from "react";
import { EditorScroll } from "./editorTabs.js";
import { useProjectStore } from "../store/projectStore.js";
import { type WorkspaceProps, singletonModules } from "../workspace.js";
import { BlockGuiEditor } from "./BlockGuiEditor.js";
import { CreateDefinition } from "./DefinitionForm.js";
import { CreateEntity, EntityGuiEditor } from "./EntityGuiEditor.js";
import { entityInfo } from "./entity.js";
import { CreateFeature, FeatureGuiEditor } from "./FeatureGuiEditor.js";
import { featureInfo } from "./feature.js";
import { FileContent } from "./FileContent.js";
import { LootGuiEditor } from "./LootGuiEditor.js";
import { TradeGuiEditor } from "./TradeGuiEditor.js";
import { tradeInfo } from "./trade.js";
import { LibraryHeader, ResourceCard, ResourceEditorHeader } from "./ResourceLibrary.js";
import { blockInfo, editable, isRow, readJson, rows, str, translation, type Row } from "./blockLoot.js";
import { PackCreate } from "./PackCreate.js";
import { DefinitionTemplates } from "./VanillaPicker.js";
import { ManifestNotice, PackFieldsEditor, PackGuiEditor } from "./PackGuiEditor.js";
import { isPackKind } from "./packFields.js";
import { arrayFiles, lineFiles, packDocs, packInfo, parseDocument } from "./packDefinitions.js";


export function DefinitionWorkspace({
  module,
  paths,
  section,
  navigate,
}: WorkspaceProps): ReactElement {
  const selectedPath = useProjectStore((s) => s.selectedPath);
  const snapshot = useProjectStore((s) => s.snapshot);
  const selectFile = useProjectStore((s) => s.selectFile);
  const updateTextFile = useProjectStore((s) => s.updateTextFile);
  const [search, setSearch] = useState("");
  const { id, label, icon: Icon } = module;
  const entity = id === "entities" || id === "spawn_rules";
  const feature = id === "features" || id === "feature_rules";
  const trading = id === "trading";
  const pack = isPackKind(id);
  if (!entity && !feature && !trading && !pack && id !== "blocks" && id !== "loot_tables") throw new Error("未知编辑器");
  const block = id === "blocks";
  const singleFile = singletonModules.has(id) && paths.length === 1;
  const path =
    selectedPath && module.matches(selectedPath) && snapshot.files[selectedPath]
      ? selectedPath
      : "";
  useEffect(() => {
    if (singleFile && section === "list" && paths[0]) {
      selectFile(paths[0]);
      navigate(id, "edit");
    }
  }, [singleFile, section, paths, id, selectFile, navigate]);
  function open(target: string) {
    selectFile(target);
    navigate(id, "edit");
  }
  const info = (file: string) => {
    if (pack) {
      const content = snapshot.files[file];
      if(lineFiles.has(id) && content?.kind === "text") return packInfo(file,{source:content.content},id);
      const data = content?.kind === "text" ? parseDocument(content.content) : undefined;
      const doc = arrayFiles.has(id) ? (Array.isArray(data) ? { __array: data } : undefined) : isRow(data) ? data : undefined;
      return packInfo(file, doc, id);
    }
    const doc = readJson(snapshot, file);
    if (trading) return tradeInfo(file, doc);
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
      onCreated: (file: string, mode: "gui" | "code" = "gui") => {
        setSearch("");
        if (mode === "code") navigate(id, "code");
        else open(file);
      },
    };
    const entries = paths
      .map(info)
      .filter((entry) => entry.keywords.includes(search.trim().toLowerCase()));
    return (
      <div className="min-w-0 flex-1 overflow-y-auto">
        <div className={id === "manifests" ? "page @container space-y-4" : "page space-y-5"}>
          <LibraryHeader
            kind={id}
            count={paths.length}
            query={search}
            setQuery={setSearch}
            navigate={navigate}
            placeholder={trading ? "搜索路径、支付或获得物品 ID" : id === "loot_tables" ? "搜索文件名或掉落物 ID" : undefined}
          >
            <DefinitionTemplates kind={id} onOpen={createProps.onCreated} />
          </LibraryHeader>
          {!entries.length && (
            <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-ink/10 py-20 text-zinc-400">
              <Icon size={36} />
              {paths.length
                ? "没有匹配结果"
                : id === "manifests"
                  ? "当前项目未找到 manifest.json，可在「项目文件」中查看或新建。"
                  : "还没有" + label + "，点击「新建" + label + "」开始。"}
            </div>
          )}
          {id === "manifests" && entries.length > 0 && (
            <>
              <ManifestNotice />
              <div className={`grid items-start gap-4 ${entries.length > 1 ? "@[64rem]:grid-cols-2" : ""}`}>
                {entries.map(({ file, doc, valid, title }) => {
                  const client = /^RP\//i.test(file);
                  return (
                    <section key={file} aria-label={file} className="min-w-0 space-y-3">
                      <header className="flex flex-wrap items-center gap-2 border-b border-ink/10 pb-2">
                        <span className={`rounded px-2 py-1 text-xs font-semibold ${
                          client ? "bg-sky-400/15 text-sky-300" : "bg-emerald-400/15 text-emerald-300"
                        }`}>
                          {client ? "资源包" : "行为包"}
                        </span>
                        <div className="min-w-0 flex-1">
                          <h2 className="truncate text-sm font-semibold" title={title}>{title}</h2>
                          <code className="block truncate text-xs text-zinc-400">{file}</code>
                        </div>
                        {valid && (
                          <button
                            type="button"
                            className="action min-h-8 px-2"
                            title="单独打开"
                            aria-label={`单独打开 ${file}`}
                            onClick={() => open(file)}
                          >
                            <Maximize2 size={14} />
                          </button>
                        )}
                        <button
                          type="button"
                          className="action min-h-8 gap-1 px-2 text-xs"
                          aria-label={`编辑 JSON ${file}`}
                          onClick={() => {
                            selectFile(file);
                            navigate(id, "code");
                          }}
                        >
                          <Code2 size={15} /> JSON
                        </button>
                      </header>
                      {valid && doc ? (
                        <PackFieldsEditor kind="manifests" path={file} doc={doc} />
                      ) : (
                        <p className="text-sm text-amber-300">无法读取包清单，请打开 JSON 检查文件内容。</p>
                      )}
                    </section>
                  );
                })}
              </div>
            </>
          )}
          {id !== "manifests" && (
            <div className="grid gap-3 xl:grid-cols-2">
              {entries.map(({ file, title, valid, detail }) => (
                <ResourceCard
                  key={file}
                  kind={id}
                  path={file}
                  title={title}
                  valid={valid}
                  navigate={navigate}
                >
                  <span className="flex min-w-0 items-center gap-3 p-4">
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
                  </span>
                </ResourceCard>
              ))}
            </div>
          )}
        </div>
        {section === "create" &&
          (id === "manifests" ? null : pack ? (
            <PackCreate kind={id} paths={paths} onClose={createProps.onClose} onCreated={createProps.onCreated} />
          ) : feature ? (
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
  const client = /^RP\//i.test(path);
  const formatVersion = typeof doc?.format_version === "string" ? doc.format_version : "";
  const subtitle = pack
    ? `${client ? "资源包" : "行为包"}${formatVersion ? ` · ${formatVersion}` : ""} · ${path}`
    : undefined;
  const headerExtra = pack ? (
    <>
      {singleFile && id !== "manifests" && (
        <button
          type="button"
          className="action min-h-8 gap-1 px-2 text-xs text-emerald-300"
          title={"向" + label + "追加条目"}
          onClick={() => navigate(id, "create")}
        >
          <Plus size={14} />
          <span className="hidden lg:inline">追加</span>
        </button>
      )}
      {id !== "functions" && id !== "behavior_texts" && (
        <a
          className="action min-h-8 gap-1 px-2 text-xs text-zinc-400"
          href={packDocs(id, client)}
          target="_blank"
          rel="noreferrer"
          title="查看格式参考文档"
        >
          <ExternalLink size={14} />
          <span className="hidden lg:inline">参考</span>
        </a>
      )}
    </>
  ) : undefined;
  function save(next: Row) {
    updateTextFile(path, JSON.stringify(next, null, 2) + "\n");
  }
  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <ResourceEditorHeader
        kind={id}
        path={path}
        title={title}
        subtitle={subtitle}
        backLabel={singleFile ? "项目概览" : undefined}
        onBack={singleFile ? () => navigate("overview") : undefined}
        extra={headerExtra}
        gui={gui}
        navigate={navigate}
      />
      <div className="min-h-0 flex-1" key={path}>
        {!gui ? (
          <FileContent />
        ) : !valid || !doc ? (
          <div className="flex h-full flex-col items-center justify-center gap-4 p-5 text-center text-sm">
            <p className="text-amber-300">
              {!doc
                ? "无法解析 JSON。"
                : pack ? "请检查" + label + "的根节点和文件结构。"
                : trading
                  ? "请检查 tiers 中的 groups 或 trades，以及每笔交易的 wants 和 gives 数组。"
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
          <EditorScroll path={path} outline={!pack || !lineFiles.has(id)}>
            {pack ? (
              <PackGuiEditor kind={id} path={path} doc={doc} />
            ) : feature ? (
              <FeatureGuiEditor kind={id} doc={doc} path={path} save={save} navigate={navigate} />
            ) : entity ? (
              <EntityGuiEditor kind={id} doc={doc} path={path} save={save} navigate={navigate} />
            ) : block ? (
              <BlockGuiEditor doc={doc} path={path} save={save} navigate={navigate} />
            ) : trading ? (
              <TradeGuiEditor doc={doc} save={save} />
            ) : (
              <LootGuiEditor doc={doc} path={path} save={save} navigate={navigate} />
            )}
          </EditorScroll>
        )}
      </div>
    </div>
  );
}
