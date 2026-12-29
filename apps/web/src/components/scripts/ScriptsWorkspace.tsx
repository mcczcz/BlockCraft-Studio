import { Code2, FileCode2, FolderTree, Network, Plus, Settings2 } from "lucide-react";
import { ScriptCheckPanel } from "./ScriptCheckPanel.js";
import { useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { useProjectStore } from "../../store/projectStore.js";
import type { WorkspaceProps } from "../../workspace.js";
import { FileContent } from "../FileContent.js";
import { Panel } from "../Panel.js";
import { EditorAI } from "../assistant/EditorAI.js";
import {
  createScript,
  enableScripts,
  forms,
  manifestPath,
  scriptInfo,
  server,
  versions,
} from "./scriptProject.js";

export function ScriptsWorkspace({ paths, section, navigate }: WorkspaceProps) {
  const selected = useProjectStore((s) => s.selectedPath);
  const selectFile = useProjectStore((s) => s.selectFile);
  const applySnapshot = useProjectStore((s) => s.applySnapshot);
  const info = useProjectStore(
    useShallow((s) => {
      const { entry, path, ready, error, core, ui } = scriptInfo(s.snapshot);
      return { entry, path, ready, error, core, ui, exists: !!s.snapshot.files[path] };
    }),
  );
  const current = selected && paths.includes(selected) ? selected : null;
  const editing = current && (section === "edit" || section === "code");
  const [name, setName] = useState("");
  const [language, setLanguage] = useState("js");
  const [checking, setChecking] = useState(false);
  const [link, setLink] = useState(true);
  const [error, setError] = useState("");

  function open(path: string) {
    selectFile(path);
    navigate("scripts", "edit");
  }

  function enable(withForms: boolean) {
    applySnapshot(
      enableScripts(useProjectStore.getState().snapshot, withForms),
      withForms && current ? current : info.path,
    );
    navigate("scripts", "edit");
  }

  function close() {
    setError("");
    setName("");
    setLanguage("js");
    setLink(true);
    navigate("scripts", current ? "edit" : "list");
  }

  return (
    <>
      <aside
        className={
          "min-h-0 w-full shrink-0 flex-col overflow-auto border-ink/8 bg-zinc-900/60 md:flex md:w-64 md:border-r lg:w-72 " +
          (editing ? "hidden" : "flex")
        }
      >
        <div className="space-y-3 border-b border-ink/8 p-3">
          <div className="flex items-center gap-2">
            <Code2 size={18} className="text-emerald-300" />
            <h2 className="flex-1 text-sm font-semibold">脚本 SAPI</h2>
            <EditorAI kind="scriptProject" path={info.ready ? info.path : manifestPath} label="AI" />
            <button
              type="button"
              className="action min-h-8 px-2 text-xs"
              onClick={() => {
                selectFile(manifestPath);
                navigate("manifests", "edit");
              }}
            >
              <Settings2 size={14} /> 清单
            </button>
          </div>
          <div className="space-y-2 rounded-lg border border-ink/8 bg-zinc-950/50 p-3 text-xs text-zinc-400">
            <div className="flex items-center justify-between">
              <span className={info.ready ? "text-emerald-300" : "text-amber-300"}>
                {info.ready ? "已配置入口" : "待配置入口"}
              </span>
              <span>{info.path.endsWith(".ts") ? "TS → JS" : "JavaScript"}</span>
            </div>
            <code className="block break-all text-zinc-200">{info.entry}</code>
            <div className="flex justify-between">
              <span>{server}</span>
              {info.core || versions[server]}
            </div>
            {info.ui && (
              <div className="flex justify-between">
                <span>{forms}</span>
                {info.ui}
              </div>
            )}
            {((info.core && info.core !== versions[server]) ||
              (info.ui && info.ui !== versions[forms])) && (
              <p className="text-amber-300">
                补全基于 server {versions[server]} 和 server-ui {versions[forms]}
                ，与清单版本有差异。
              </p>
            )}
            {info.ready && !info.ui && (
              <button
                type="button"
                className="action min-h-7 px-0 text-xs text-emerald-300"
                title={forms + " " + versions[forms]}
                onClick={() => enable(true)}
              >
                <Plus size={14} /> 启用表单模块 {versions[forms]}
              </button>
            )}
          </div>
          {(paths.length > 0 || info.error) && (
            <button type="button" className="action w-full" onClick={() => setChecking(true)}>
              <Network size={16} /> 检查脚本与依赖
            </button>
          )}
          {info.error ? (
            <p role="alert" className="text-sm text-amber-300">
              {info.error}
            </p>
          ) : info.ready ? (
            <button
              type="button"
              className="action primary w-full"
              onClick={() => navigate("scripts", "create")}
            >
              <Plus size={16} /> 新建脚本
            </button>
          ) : (
            <>
              <p className="text-xs leading-5 text-zinc-400">
                补齐行为包清单中的脚本模块与依赖，
                {info.exists ? "沿用现有入口文件。" : "创建上方入口文件。"}
              </p>
              <button type="button" className="action primary w-full" onClick={() => enable(false)}>
                <Code2 size={16} /> {info.exists ? "配置脚本入口" : "一键创建脚本入口"}
              </button>
            </>
          )}
        </div>
        <div className="space-y-1 p-2">
          {paths.map((path) => (
            <button
              key={path}
              type="button"
              className="action w-full justify-start text-[13px]"
              aria-pressed={current === path}
              title={path}
              onClick={() => open(path)}
            >
              <FileCode2 size={15} className="shrink-0" />
              <span className="min-w-0 flex-1 truncate text-left">
                {path.slice("BP/scripts/".length)}
              </span>
              {path === info.path && info.ready && (
                <span className="text-xs text-emerald-300">入口</span>
              )}
            </button>
          ))}
        </div>
      </aside>
      {current ? (
        <div className={"min-h-0 min-w-0 flex-1 flex-col md:flex " + (editing ? "flex" : "hidden")}>
          <div className="flex shrink-0 items-center gap-2 border-b border-ink/8 p-2">
            <button type="button" className="action md:hidden" onClick={() => navigate("scripts")}>
              <FolderTree size={16} /> 目录
            </button>
            <code className="min-w-0 flex-1 truncate text-xs text-zinc-400" title={current}>
              {current}
            </code>
            <button type="button" className="action md:hidden" onClick={() => setChecking(true)}>
              <Network size={14} /> 检查
            </button>
            <EditorAI kind="script" path={current} label="脚本助手" />
          </div>
          {current.endsWith(".ts") && (
            <p className="px-3 py-2 text-xs text-zinc-400">
              {current.endsWith(".d.ts") ? "类型声明只用于检查，不写入游戏包。" :
                "导出时自动编译为 JavaScript，项目保留 TS 源码。相对导入请使用 .js 后缀。"}
            </p>
          )}
          <div
            className="min-h-0 flex-1"
            onFocusCapture={() => {
              if (section === "list") navigate("scripts", "edit");
            }}
          >
            <FileContent key={current} />
          </div>
        </div>
      ) : (
        <div className="hidden flex-1 flex-col items-center justify-center gap-3 px-6 text-center md:flex">
          <Code2 size={32} className="text-emerald-300" />
          <h2 className="text-lg font-semibold">Minecraft Script API</h2>
          <p className="max-w-sm text-sm leading-6 text-zinc-400">
            {info.ready
              ? "选择脚本开始编辑，或打开入口文件。"
              : "在左侧配置脚本入口，然后从「代码片段」插入玩家事件、定时任务或表单。"}
          </p>
          {info.ready && (
            <button type="button" className="action primary" onClick={() => open(info.path)}>
              打开 {info.entry}
            </button>
          )}
        </div>
      )}
      {checking && <ScriptCheckPanel navigate={navigate} close={() => setChecking(false)} />}
      {section === "create" && info.ready && (
        <Panel title="新建脚本" layout="confirm" onClose={close}>
          <form
            className="space-y-4 p-4"
            onSubmit={(event) => {
              event.preventDefault();
              try {
                const result = createScript(useProjectStore.getState().snapshot, name, link, language);
                applySnapshot(result.snapshot, result.path);
                setName("");
                setLanguage("js");
                setLink(true);
                setError("");
                navigate("scripts", "edit");
              } catch (err) {
                setError((err as Error).message);
              }
            }}
          >
            <div className="flex gap-2">
              {["js", "ts"].map((lang) => (
                <button key={lang} type="button" className="action flex-1" aria-pressed={language === lang}
                  onClick={() => {
                    setLanguage(lang);
                    setName(name.replace(/\.[jt]s$/i, "." + lang));
                  }}>
                  {lang === "ts" ? "TypeScript" : "JavaScript"}
                </button>
              ))}
            </div>
            <label className="block space-y-2 text-sm">
              <span>文件名 · BP/scripts/</span>
              <input
                className="control w-full"
                required
                value={name}
                placeholder={"例如 events/welcome." + language}
                onChange={(e) => {
                  setName(e.target.value);
                  const suffix = e.target.value.trim().match(/\.(js|ts)$/i);
                  if (suffix) setLanguage(suffix[1]!.toLowerCase());
                }}
              />
            </label>
            {language === "ts" && <p className="text-xs text-zinc-400">导出时自动编译为同名 .js 文件，入口会使用 .js 路径。</p>}
            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                className="mt-1"
                checked={link}
                onChange={(e) => setLink(e.target.checked)}
              />
              <span className="break-all">在 {info.entry} 中导入新脚本，进入世界时自动加载</span>
            </label>
            {error && (
              <p role="alert" className="text-sm text-amber-300">
                {error}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" className="action" onClick={close}>
                取消
              </button>
              <button className="action primary" type="submit">
                创建并打开
              </button>
            </div>
          </form>
        </Panel>
      )}
    </>
  );
}
