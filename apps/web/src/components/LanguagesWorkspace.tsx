import { ArrowUpRight, Code2, Languages, Plus, Search, Sparkles, X } from "lucide-react";
import { useContext, useMemo, useState } from "react";
import { useProjectStore } from "../store/projectStore.js";
import type { Navigate, WorkspaceProps } from "../workspace.js";
import { EditorAIContext } from "./assistant/EditorAI.js";
import { Panel } from "./Panel.js";
import { TranslationPanel } from "./TranslationPanel.js";
import {
  editLanguages,
  languageData,
  languageResource,
  langPath,
  localeNames,
  localePattern,
  registry,
  validKey,
  type LanguageData,
  type Translations,
} from "./languages.js";

function useLanguages() {
  const snapshot = useProjectStore((s) => s.snapshot);
  return useMemo(() => languageData(snapshot), [snapshot]);
}

function TranslationInput({
  data,
  locale,
  name,
}: { data: LanguageData; locale: string; name: string }) {
  const doc = data.documents.get(locale)!;
  const saved = data.value(locale, name);
  const [draft, setDraft] = useState<string>();
  const value = draft ?? saved;
  const duplicate = doc.duplicates.has(name);
  function save() {
    setDraft(undefined);
    if (draft === undefined || draft === saved || draft.includes("##")) return;
    const state = useProjectStore.getState();
    const edits = new Map([[name, draft]]);
    if (data.unsynced) state.applySnapshot(editLanguages(data, new Map([[locale, edits]])));
    else state.updateTextFile(langPath(locale), doc.patch(edits));
  }
  return (
    <div>
      <input
        className={`control w-full ${!value.trim() ? "border-amber-400/30 placeholder:text-amber-300" : ""}`}
        aria-label={`${locale} · ${name}`}
        disabled={!!data.error || duplicate}
        placeholder={doc.entries.has(name) ? "待翻译" : "缺少语言键"}
        value={value}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={save}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            setDraft(undefined);
          }
        }}
      />
      {duplicate && <p className="mt-1 text-xs text-amber-300">重复键，请在源文件中修复</p>}
      {value.includes("##") && (
        <p role="alert" className="mt-1 text-xs text-red-300">
          ## 是注释标记，无法保存
        </p>
      )}
    </div>
  );
}

export function ResourceLanguages({ path, navigate }: { path: string; navigate: Navigate }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="action gap-1 px-2 text-[13px]" title="编辑当前资源的多语言名称" onClick={() => setOpen(true)}>
        <Languages size={16} />
        名称翻译
      </button>
      {open && <ResourceNames path={path} navigate={navigate} close={() => setOpen(false)} />}
    </>
  );
}

function ResourceNames({
  path,
  navigate,
  close,
}: { path: string; navigate: Navigate; close: () => void }) {
  const data = useLanguages();
  const source = languageResource(data.snapshot, path);
  const key = source && data.sources.has(source.key) ? source.key : undefined;
  return (
    <Panel layout="confirm" title="多语言名称" onClose={close}>
      <div className="space-y-4 p-5">
        {key ? (
          <>
            <code className="block break-all text-xs text-emerald-300">{key}</code>
            {data.languages.map((locale) => (
              <label key={locale} className="block space-y-1 text-sm">
                <span>
                  {localeNames[locale]} · {locale}
                </span>
                <TranslationInput data={data} locale={locale} name={key} />
              </label>
            ))}
            {!data.languages.length && <p>请先在多语言编辑器中添加语言。</p>}
            {data.error && <p className="text-amber-300">{data.error}</p>}
          </>
        ) : (
          <p className="text-sm text-amber-300">
            未识别到语言键，请检查标识符或显示名称是否使用了翻译键。
          </p>
        )}
        <button
          type="button"
          className="action text-emerald-300"
          onClick={() => navigate("languages", "edit")}
        >
          打开多语言编辑器 <ArrowUpRight size={15} />
        </button>
      </div>
    </Panel>
  );
}

const pageSize = 50;
export function LanguagesWorkspace({ navigate, section }: WorkspaceProps) {
  const data = useLanguages();
  const { snapshot, languages, documents, keys, sources, value } = data;
  const user = useProjectStore((s) => s.user);
  const selected = useProjectStore((s) => s.selectedPath);
  const prepare = useContext(EditorAIContext);
  const [query, setQuery] = useState(() => {
    const resource = section === "edit" && selected && languageResource(snapshot, selected);
    return resource && sources.has(resource.key) ? resource.key : "";
  });
  const [missingOnly, setMissingOnly] = useState(false);
  const [page, setPage] = useState(0);
  const [dialog, setDialog] = useState<"locale" | "key" | "fill">();
  const [input, setInput] = useState("");
  const [translation, setTranslation] = useState<string[]>();
  const [error, setError] = useState("");
  const [localeFirst] = useState(() =>
    section === "edit" && selected ? languages.find((l) => langPath(l) === selected) : undefined,
  );
  const columns =
    localeFirst && languages.includes(localeFirst)
      ? [localeFirst, ...languages.filter((l) => l !== localeFirst)]
      : languages;
  const missing = keys.filter((key) => languages.some((l) => !value(l, key).trim()));
  const term = query.trim().toLowerCase();
  const matches = (missingOnly ? missing : keys).filter(
    (key) =>
      !term ||
      key.toLowerCase().includes(term) ||
      languages.some((l) => value(l, key).toLowerCase().includes(term)) ||
      sources.get(key)?.some((source) => source.id.toLowerCase().includes(term)),
  );
  const last = Math.max(0, Math.ceil(matches.length / pageSize) - 1);
  const current = Math.min(page, last);
  const visible = matches.slice(current * pageSize, (current + 1) * pageSize);
  const absent = useMemo(() => {
    const changes: Translations = new Map();
    let count = 0;
    for (const [locale, doc] of documents) {
      const edits = new Map<string, string>();
      for (const key of keys) if (!doc.entries.has(key)) edits.set(key, "");
      count += edits.size;
      if (edits.size) changes.set(locale, edits);
    }
    return { changes, count };
  }, [documents, keys]);
  function openFile(path: string) {
    useProjectStore.getState().selectFile(path);
    navigate("files", "edit");
  }
  function openDialog(type: typeof dialog) {
    setError("");
    setInput("");
    setDialog(type);
  }
  function commit(changes: Translations, next = languages) {
    useProjectStore.getState().applySnapshot(editLanguages(data, changes, next));
    openDialog(undefined);
  }
  function add() {
    const name = input.trim();
    if (dialog === "locale") {
      if (!localePattern.test(name)) return setError("请填写语言代码，例如 zh_TW。");
      if (languages.some((l) => l.toLowerCase() === name.toLowerCase()))
        return setError("该语言已经存在。");
      commit(new Map(), [...languages, name]);
    } else if (dialog === "key") {
      if (!validKey(name)) return setError("语言键不能为空或包含空白、#、=。");
      if (keys.includes(name)) return setError("语言键已存在，请直接编辑对应行。");
      commit(new Map(languages.map((l) => [l, new Map([[name, ""]])])));
      setQuery(name);
      setPage(0);
    } else commit(absent.changes);
  }
  function remove(locale: string) {
    if (
      window.confirm(
        `移除 ${locale} 将删除 ${langPath(locale)} 及其中的全部译文和注释，并更新 languages.json。确定继续？`,
      )
    ) {
      commit(
        new Map(),
        languages.filter((l) => l !== locale),
      );
    }
  }
  function translate(list: string[]) {
    if (user) setTranslation(list);
    else prepare?.({ prompt: "" });
  }
  const canTranslate = !data.error && languages.length > 1;
  return (
    <div className="min-w-0 flex-1 overflow-y-auto">
      <div className="mx-auto max-w-[100rem] space-y-4 px-4 py-5 sm:px-7 sm:py-8">
        <div className="flex flex-wrap items-center gap-2">
          <Languages className="text-emerald-300" size={24} />
          <h1 className="text-xl font-semibold sm:text-2xl">多语言编辑器</h1>
          <span className="chip">{languages.length} 种语言</span>
          <div className="ml-auto flex flex-wrap gap-1">
            <button
              type="button"
              className="action"
              disabled={!!data.error || !languages.length}
              onClick={() => openDialog("key")}
            >
              <Plus size={16} />
              新增语言键
            </button>
            <button
              type="button"
              className="action primary"
              disabled={!!data.error}
              onClick={() => openDialog("locale")}
            >
              <Plus size={16} />
              添加语言
            </button>
          </div>
        </div>
        {(data.error || data.unsynced) && (
          <div className="flex flex-wrap items-center gap-2 rounded-xl bg-amber-400/10 p-3 text-sm text-amber-300">
            {data.error || "语言清单与实际文件不一致。同步将合并已有语言并创建缺失的空文件。"}
            {!data.error && (
              <button type="button" className="action" onClick={() => commit(new Map())}>
                同步语言清单
              </button>
            )}
            {snapshot.files[registry] && (
              <button type="button" className="action" onClick={() => openFile(registry)}>
                查看 languages.json
              </button>
            )}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-0 flex-[1_1_16rem]">
            <Search size={16} className="absolute left-3 top-3 text-zinc-400" />
            <input
              type="search"
              className="control w-full pl-9"
              aria-label="搜索语言键、译文或资源 ID"
              placeholder="搜索语言键、译文或资源 ID"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(0);
              }}
            />
          </div>
          <button
            type="button"
            className="action"
            aria-pressed={missingOnly}
            onClick={() => {
              setMissingOnly(!missingOnly);
              setPage(0);
            }}
          >
            仅看缺失 · {missing.length}
          </button>
          <button
            type="button"
            className="action"
            title="为所有语言补上缺失的空键，保留已有译文"
            disabled={!absent.count || !!data.error}
            onClick={() => openDialog("fill")}
          >
            补齐语言键 · {absent.count}
          </button>
          <button
            type="button"
            className="action text-emerald-300"
            disabled={!canTranslate || !matches.length}
            onClick={() => translate(matches)}
          >
            <Sparkles size={16} />
            {user ? "AI 批量翻译" : "登录后使用 AI 翻译"}
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
          <span>
            显示 {matches.length} / {keys.length} 个语言键
          </span>
          <span>· 回车或移出输入框保存，Esc 放弃当前输入</span>
          {last > 0 && (
            <div className="ml-auto flex items-center gap-2">
              <button
                type="button"
                className="action"
                disabled={!current}
                onClick={() => setPage(current - 1)}
              >
                上一页
              </button>
              {current + 1} / {last + 1}
              <button
                type="button"
                className="action"
                disabled={current === last}
                onClick={() => setPage(current + 1)}
              >
                下一页
              </button>
            </div>
          )}
        </div>
        {languages.length ? (
          <div className="max-h-[68dvh] overflow-auto rounded-xl border border-ink/10 bg-zinc-900">
            <table className="w-full border-separate border-spacing-0 text-left text-sm">
              <thead className="sticky top-0 z-10 bg-zinc-900">
                <tr>
                  <th className="min-w-44 border-b border-ink/10 bg-zinc-900 px-4 py-3 font-medium sm:sticky sm:left-0 sm:min-w-64">
                    语言键 / 关联资源
                  </th>
                  {columns.map((locale) => (
                    <th key={locale} className="min-w-60 border-b border-ink/10 p-3 font-medium">
                      <div className="flex items-center gap-1">
                        <span>{localeNames[locale] ?? locale}</span>
                        <button
                          type="button"
                          className="action ml-auto px-2"
                          disabled={!snapshot.files[langPath(locale)]}
                          title={`编辑 ${locale}.lang 源文件`}
                          onClick={() => openFile(langPath(locale))}
                        >
                          <Code2 size={15} />
                        </button>
                        <button
                          type="button"
                          className="action px-2 text-zinc-400"
                          disabled={!!data.error || languages.length === 1}
                          title={`移除 ${locale}`}
                          onClick={() => remove(locale)}
                        >
                          <X size={15} />
                        </button>
                      </div>
                      <div className="flex gap-2 text-xs font-normal text-zinc-400">
                        <code>{locale}</code> · {keys.filter((k) => value(locale, k).trim()).length}{" "}
                        / {keys.length} 已译
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visible.map((name) => (
                  <tr key={name} className="hover:bg-ink/[0.03]">
                    <td className="max-w-80 border-b border-ink/7 bg-zinc-900 px-4 py-3 sm:sticky sm:left-0">
                      <div className="flex items-center gap-2">
                        <code className="min-w-0 break-all text-xs text-zinc-300">{name}</code>
                        {canTranslate && languages.some((l) => !value(l, name).trim()) && (
                          <button
                            type="button"
                            className="action ml-auto shrink-0 px-2 text-emerald-300"
                            title={`AI 翻译 ${name}`}
                            onClick={() => translate([name])}
                          >
                            <Sparkles size={14} />
                          </button>
                        )}
                      </div>
                      {sources.get(name)?.map((source) => (
                        <button
                          type="button"
                          key={source.path}
                          title={source.path}
                          className="mt-1 flex max-w-full items-center gap-1 text-xs text-emerald-300 hover:underline"
                          onClick={() => {
                            useProjectStore.getState().selectFile(source.path);
                            navigate(source.kind, "edit");
                          }}
                        >
                          <span className="truncate">
                            {source.label} · {source.id}
                          </span>
                          <ArrowUpRight size={13} />
                        </button>
                      ))}
                    </td>
                    {columns.map((locale) => (
                      <td key={locale} className="border-b border-ink/7 p-2">
                        <TranslationInput data={data} locale={locale} name={name} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            {!visible.length && (
              <p className="p-10 text-center text-sm text-zinc-400">
                {query
                  ? "没有匹配的语言键或译文"
                  : missingOnly
                    ? "没有缺失的翻译"
                    : "还没有语言键，点击「新增语言键」开始。"}
              </p>
            )}
          </div>
        ) : (
          <p className="surface text-center text-sm text-zinc-400">
            项目还没有语言文件，点击「添加语言」创建第一种语言。
          </p>
        )}
      </div>
      {dialog && (
        <Panel
          layout="confirm"
          title={dialog === "locale" ? "添加语言" : dialog === "key" ? "新增语言键" : "补齐语言键"}
          onClose={() => openDialog(undefined)}
        >
          <form
            className="space-y-4 p-5"
            onSubmit={(e) => {
              e.preventDefault();
              add();
            }}
          >
            {dialog === "fill" ? (
              <p className="text-sm">
                为整个项目的 {absent.changes.size} 个语言文件补齐 {absent.count}{" "}
                个空键。已有译文和注释保持不变，此操作不会调用 AI。
              </p>
            ) : (
              <>
                <input
                  autoFocus
                  className="control w-full"
                  required
                  list={dialog === "locale" ? "locale-choices" : undefined}
                  aria-label={dialog === "locale" ? "语言代码" : "语言键"}
                  placeholder={
                    dialog === "locale"
                      ? "选择或输入语言代码，例如 zh_TW"
                      : "例如 item.demo:ruby.name"
                  }
                  value={input}
                  onChange={(e) => {
                    setInput(e.target.value);
                    setError("");
                  }}
                />
                {dialog === "locale" && (
                  <datalist id="locale-choices">
                    {Object.entries(localeNames)
                      .filter(([code]) => !languages.includes(code))
                      .map(([code, label]) => (
                        <option key={code} value={code}>
                          {label}
                        </option>
                      ))}
                  </datalist>
                )}
                <p className="text-xs text-zinc-400">
                  {dialog === "locale"
                    ? "将创建空白 .lang 文件并更新 languages.json。"
                    : "将在所有语言文件中添加此键，译文留空。"}
                </p>
              </>
            )}
            {error && (
              <p role="alert" className="text-sm text-red-300">
                {error}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" className="action" onClick={() => openDialog(undefined)}>
                取消
              </button>
              <button type="submit" className="action primary">
                {dialog === "fill" ? "确认补齐" : "添加"}
              </button>
            </div>
          </form>
        </Panel>
      )}
      {translation && user && (
        <TranslationPanel
          data={data}
          keys={translation}
          userId={user.id}
          close={() => setTranslation(undefined)}
        />
      )}
    </div>
  );
}
