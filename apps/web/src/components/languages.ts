import { VirtualFileSystem, type VfsSnapshot } from "@mc-studio/bedrock";
import { obj, readJson, str } from "./blockLoot.js";

export const registry = "RP/texts/languages.json";
export const langPath = (locale: string) => `RP/texts/${locale}.lang`;
export const localePattern = /^[a-zA-Z]{2,3}(?:[_-][a-zA-Z0-9]{2,8})*$/;
export const validKey = (key: string) => /^[^#=\s]+$/.test(key);
export const localeNames: Record<string, string> = {
  zh_CN: "简体中文",
  zh_TW: "繁體中文",
  en_US: "English (US)",
  en_GB: "English (UK)",
  ja_JP: "日本語",
  ko_KR: "한국어",
  fr_FR: "Français",
  de_DE: "Deutsch",
  es_ES: "Español",
  pt_BR: "Português",
  ru_RU: "Русский",
  it_IT: "Italiano",
};

// Keep the original lines: only replace the value, not the key, whitespace or inline comment.
export function parseLang(text: string) {
  const lines = text.split(/(?<=\n)/);
  const entries = new Map<
    string,
    { index: number; prefix: string; value: string; suffix: string }
  >();
  const duplicates = new Set<string>();
  lines.forEach((line, index) => {
    const match = /^([^\S\r\n]*([^#=\s]+)[^\S\r\n]*=)(.*?)([ \t]*##.*)?(\r?\n)?$/.exec(line);
    if (!match) return;
    const key = match[2]!;
    if (entries.has(key)) duplicates.add(key);
    entries.set(key, {
      index,
      prefix: match[1]!,
      value: match[3]!,
      suffix: (match[4] ?? "") + (match[5] ?? ""),
    });
  });
  return {
    entries,
    duplicates,
    patch(changes: Map<string, string>) {
      const next = [...lines];
      const append: string[] = [];
      for (const [key, value] of changes) {
        if (!validKey(key) || /[\r\n]|##/.test(value))
          throw new Error("语言键或译文格式无效，译文不能包含换行或 ##。");
        if (duplicates.has(key)) throw new Error(`语言键 ${key} 重复，请先在源文件中处理。`);
        const entry = entries.get(key);
        if (entry) next[entry.index] = entry.prefix + value + entry.suffix;
        else append.push(`${key}=${value}`);
      }
      const newline = text.includes("\r\n") ? "\r\n" : "\n";
      let result = next.join("");
      if (append.length) {
        if (result && !result.endsWith("\n") && result !== "\uFEFF") result += newline;
        result += append.join(newline) + newline;
      }
      return result;
    },
  };
}

const resources = {
  items: ["minecraft:item", "item", "物品"],
  blocks: ["minecraft:block", "tile", "方块"],
  entities: ["minecraft:entity", "entity", "实体"],
} as const;

export function resourceIdentity(snapshot: VfsSnapshot, path: string) {
  const kind = /^BP\/(items|blocks|entities)\/.+\.json$/i.exec(path)?.[1]?.toLowerCase() as
    | keyof typeof resources
    | undefined;
  if (!kind) return;
  const [root, prefix, label] = resources[kind];
  const body = obj(readJson(snapshot, path)?.[root]);
  const id = str(obj(body.description).identifier);
  if (!id) return;
  const display = obj(body.components)["minecraft:display_name"];
  const explicit = str(display) || str(obj(display).value);
  const key = explicit || `${prefix}.${id}.name`;
  return { kind, path, label, id, key, explicit };
}

export function languageResource(snapshot: VfsSnapshot, path: string) {
  const source = resourceIdentity(snapshot, path);
  if (source && validKey(source.key)) return source;
}

type Source = NonNullable<ReturnType<typeof languageResource>>;
export function languageData(snapshot: VfsSnapshot) {
  const files = snapshot.files;
  const manifest = files[registry];
  let registered: string[] = [];
  let error = "";
  if (manifest) {
    try {
      const list = JSON.parse(
        manifest.kind === "text" ? manifest.content.replace(/^\uFEFF/, "") : "",
      );
      if (
        !Array.isArray(list) ||
        !list.every((v) => typeof v === "string" && localePattern.test(v))
      )
        throw new Error();
      registered = list;
    } catch {
      error = "languages.json 不是有效的语言代码数组，请先修复源文件。";
    }
  }
  const locales = new Set(registered);
  const sources = new Map<string, Source[]>();
  const keys = new Set<string>();
  for (const path of Object.keys(files)) {
    const locale = /^RP\/texts\/([^/]+)\.lang$/.exec(path)?.[1];
    if (locale && localePattern.test(locale)) locales.add(locale);
    const source = languageResource(snapshot, path);
    if (source) {
      const list = sources.get(source.key) ?? [];
      list.push(source);
      sources.set(source.key, list);
    }
  }
  const documents = new Map<string, ReturnType<typeof parseLang>>();
  for (const locale of locales) {
    const entry = files[langPath(locale)];
    if (entry?.kind === "binary") error = `${langPath(locale)} 不是文本文件，请先修复。`;
    const doc = parseLang(entry?.kind === "text" ? entry.content : "");
    documents.set(locale, doc);
    for (const key of doc.entries.keys()) keys.add(key);
  }
  for (const [key, list] of sources) {
    // A plain literal display name is not a missing translation.
    if (keys.has(key) || list.some((source) => !source.explicit) || /[.:]/.test(key)) keys.add(key);
    else sources.delete(key);
  }
  const languages = [...locales];
  const unsynced =
    languages.length !== registered.length ||
    languages.some((l, i) => l !== registered[i] || !files[langPath(l)]);
  const value = (locale: string, key: string) =>
    documents.get(locale)?.entries.get(key)?.value ?? "";
  return { snapshot, languages, documents, sources, keys: [...keys], value, error, unsynced };
}

export type LanguageData = ReturnType<typeof languageData>;
export type Translations = Map<string, Map<string, string>>;

export function editLanguages(
  data: LanguageData,
  changes: Translations,
  languages = data.languages,
) {
  if (data.error) throw new Error(data.error);
  const vfs = VirtualFileSystem.fromSnapshot(data.snapshot);
  for (const old of data.languages) if (!languages.includes(old)) vfs.delete(langPath(old));
  if (data.unsynced || languages !== data.languages) vfs.writeJson(registry, languages);
  for (const locale of languages) {
    const path = langPath(locale);
    const edits = changes.get(locale);
    if (edits || !vfs.has(path)) {
      const doc = data.documents.get(locale) ?? parseLang("");
      vfs.writeText(path, edits ? doc.patch(edits) : "");
    }
  }
  return vfs.toSnapshot();
}
