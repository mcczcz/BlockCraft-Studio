import { SHORT_NAME_REGEX } from "@mc-studio/bedrock";
import { useMemo, useState } from "react";
import { useProjectStore } from "../store/projectStore.js";
import { AudioPreview } from "./AudioPreview.js";
import { Field } from "./DefinitionForm.js";
import { Panel } from "./Panel.js";
import { DefinitionTemplates } from "./VanillaPicker.js";
import { isRow, obj } from "./blockLoot.js";
import {
  editDocument,
  lineFiles,
  legacySounds,
  newPackFile,
  packInfo,
  parseDocument,
  projectAudio,
} from "./packDefinitions.js";
import { packLabels, type PackKind } from "./packFields.js";

// Shared registry files receive one entry at a time. Never replace a malformed registry.
function appendEntry(kind: PackKind, existing: unknown, fresh: unknown, id: string) {
  if (Array.isArray(fresh) && Array.isArray(existing)) {
    if (existing.some((item) => item === id || obj(item).atlas_tile === id)) return;
    return { path: [-1], value: fresh[0] };
  }
  if (!isRow(existing) || !isRow(fresh)) return;
  if (kind === "ticks" || kind === "ui_definitions") {
    const key = kind === "ticks" ? "values" : "ui_defs";
    const values = existing[key];
    if (values === undefined) return { path: [key], value: fresh[key] };
    if (!Array.isArray(values) || values.includes(id)) return;
    return { path: [key, -1], value: id };
  }
  if (kind === "aim_categories") {
    const key = "minecraft:aim_assist_categories";
    const groups = obj(existing[key]).categories;
    if (!Array.isArray(groups) || groups.some((c) => obj(c).name === id)) return;
    return { path: [key, "categories", -1], value: { name: id, priorities: {} } };
  }
  if (kind === "item_catalog") {
    const key = "minecraft:crafting_items_catalog";
    const categories = obj(existing[key]).categories;
    const incoming = obj(fresh[key]).categories;
    if (!Array.isArray(categories) || !Array.isArray(incoming)) return;
    const index = categories.findIndex((c) => obj(c).category_name === "items");
    if (index < 0) return { path: [key, "categories", -1], value: incoming[0] };
    const groups = obj(categories[index]).groups;
    if (
      !Array.isArray(groups) ||
      groups.some((g) => isRow(g) && Array.isArray(g.items) && g.items.includes(id))
    )
      return;
    return { path: [key, "categories", index, "groups", -1], value: { items: [id] } };
  }
  const sections: Partial<Record<PackKind, string>> = {
    sound_definitions: "sound_definitions",
    texture_atlases: "texture_data",
    sound_events: "block_sounds",
    legacy_biomes: "biomes",
    block_sounds: "",
    music: "",
  };
  const section = sections[kind];
  if (section === undefined) return;
  const value = section ? obj(fresh[section])[id] : fresh[id];
  if (section && !(kind === "sound_definitions" && legacySounds(existing))) {
    const entries = existing[section];
    if (entries === undefined && kind !== "sound_definitions")
      return { path: [section], value: fresh[section] };
    if (!isRow(entries) || Object.hasOwn(entries, id)) return;
    return { path: [section, id], value };
  }
  if (!Object.hasOwn(existing, id)) return { path: [id], value };
}

export function PackCreate({
  kind,
  paths,
  onClose,
  onCreated,
}: {
  kind: PackKind;
  paths: string[];
  onClose: () => void;
  onCreated: (path: string, mode?: "gui" | "code") => void;
}) {
  const files = useProjectStore((s) => s.snapshot.files);
  const allPaths = useProjectStore((s) => s.paths);
  const namespace = useProjectStore((s) => s.namespace);
  const update = useProjectStore((s) => s.updateTextFile);
  const sounds = kind === "sound_definitions";
  const biome = kind === "biomes";
  const [client, setClient] = useState(!biome);
  const [terrain, setTerrain] = useState(false);
  const [name, setName] = useState("");
  const audio = useMemo(() => (sounds ? projectAudio(allPaths) : []), [sounds, allPaths]);
  const [clip, setClip] = useState(audio[0]?.name ?? "");
  const draft = newPackFile(kind, client, namespace, name, clip, files, terrain);
  const { path, id, doc } = draft;
  const target = paths.find((p) => p.toLowerCase() === path.toLowerCase()) ?? path;
  const current = files[target];
  const pack = path.slice(0, 3);
  const existing = useMemo(
    () => (current?.kind === "text" ? parseDocument(current.content) : undefined),
    [current],
  );
  const taken = useMemo(
    () =>
      new Set(
        paths.flatMap((file) => {
          const entry = files[file];
          return entry?.kind === "text" && file.slice(0, 3) === pack
            ? packInfo(file, obj(parseDocument(entry.content)), kind).ids
            : [];
        }),
      ),
    [pack, kind, paths, files],
  );
  const locale = kind === "language_lists" || kind === "behavior_texts";
  const nested = [
    "functions",
    "texture_sets",
    "texture_list",
    "ticks",
    "ui_documents",
    "ui_definitions",
  ].includes(kind);
  const valid = locale
    ? /^[a-z]{2,3}_[A-Z]{2}$/.test(name)
    : sounds
      ? /^[a-z0-9_-]+(\.[a-z0-9_-]+)*$/.test(name)
      : nested
        ? /^[a-z0-9_-]+(\/[a-z0-9_-]+)*$/.test(name) && !/^_(ui_defs|global_variables)$/.test(name)
        : SHORT_NAME_REGEX.test(name);
  const reserved =
    kind === "cameras" && (name === "categories" || /(^|_)aim_assist_preset$/.test(name));
  const append = current ? appendEntry(kind, existing, doc, id) : undefined;
  const error = !valid
    ? ""
    : reserved
      ? "此文件名用于辅助瞄准，请换一个名称。"
      : current && (lineFiles.has(kind) || existing === undefined)
        ? "文件已存在，无法追加此类型内容。"
        : current && !append
          ? "文件或条目已存在，或当前文件结构不支持追加。"
          : !current && kind !== "texture_atlases" && taken.has(id)
            ? "标识符已存在。"
            : "";
  function create() {
    if (!valid || error || kind === "manifests") return;
    if (current) {
      if (current.kind !== "text" || !append) return;
      update(target, editDocument(current.content, append.path, append.value));
    } else
      update(
        target,
        lineFiles.has(kind) ? String(obj(doc).source) : JSON.stringify(doc, null, 2) + "\n",
      );
    onCreated(target);
  }
  return (
    <Panel title={"新建" + packLabels[kind]} layout="confirm" onClose={onClose}>
      <form
        className="grid gap-4 p-5"
        onSubmit={(e) => {
          e.preventDefault();
          create();
        }}
      >
        <DefinitionTemplates kind={kind} onOpen={onCreated} />
        {(biome ||
          kind === "animation_controllers" ||
          kind === "animations" ||
          kind === "language_lists") && (
          <Field label="所在包">
            <select
              className="control"
              value={client ? "RP" : "BP"}
              onChange={(e) => setClient(e.target.value === "RP")}
            >
              <option value="BP">行为包（BP）</option>
              <option value="RP">资源包（RP）</option>
            </select>
          </Field>
        )}
        {(kind === "texture_atlases" || kind === "geometries") && (
          <Field label="目标类型">
            <select
              className="control"
              value={terrain ? "block" : "other"}
              onChange={(e) => setTerrain(e.target.value === "block")}
            >
              <option value="other">{kind === "geometries" ? "实体模型" : "物品图集"}</option>
              <option value="block">{kind === "geometries" ? "方块模型" : "地形图集"}</option>
            </select>
          </Field>
        )}
        <Field
          label={
            locale
              ? "语言代码"
              : sounds
                ? "声音事件名称"
                : kind === "item_catalog"
                  ? "物品名称"
                  : nested
                    ? "相对路径（不含扩展名）"
                    : "名称"
          }
        >
          <div className="flex items-center gap-2">
            <input
              required
              className="control flex-1"
              spellCheck={false}
              autoCapitalize="none"
              value={name}
              onChange={(e) => setName(e.target.value.trim())}
              placeholder={locale ? "zh_CN" : sounds ? "block.crystal.hit" : "crystal"}
            />
          </div>
        </Field>
        {sounds && (
          <Field label="音频路径（不含扩展名）">
            <input
              className="control"
              list="new-sound-paths"
              placeholder={"sounds/" + (name || "example")}
              value={clip}
              onChange={(e) => setClip(e.target.value)}
            />
            <datalist id="new-sound-paths">
              {audio.map(({ path, name }) => (
                <option key={path} value={name} />
              ))}
            </datalist>
          </Field>
        )}
        {audio
          .filter((a) => a.name === clip)
          .map((a) => (
            <AudioPreview key={a.path} path={a.path} />
          ))}
        <div className="space-y-1 break-all rounded-lg bg-ink/5 p-3 text-xs text-zinc-400">
          {valid && <p className="text-emerald-300">{id}</p>}
          {valid ? (
            <p>{target}</p>
          ) : (
            <p>
              {locale
                ? "例如 zh_CN 或 en_US"
                : nested
                  ? "小写名称，用 / 分隔目录。"
                  : sounds
                    ? "可用小写字母、数字、下划线、短横线和点号。"
                    : "小写字母开头，可用小写字母、数字和下划线，最多 64 个字符。"}
            </p>
          )}
          {current && append && <p>将向已有文件追加条目。</p>}
          {sounds && <p>可在资源包文件的 sounds 目录导入 OGG 音频。</p>}
          {biome && (
            <p>
              {client
                ? "使用与行为包相同的名称来关联群系外观。"
                : "初始规则会替换部分平原，可在替换规则中调整。"}
            </p>
          )}
          {kind === "attachables" && <p>请使用对应物品名称，创建后替换示例模型与贴图。</p>}
        </div>
        {error && (
          <p role="alert" className="text-sm text-amber-300">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" className="action" onClick={onClose}>
            取消
          </button>
          <button type="submit" className="action primary" disabled={!valid || !!error}>
            创建并编辑
          </button>
        </div>
      </form>
    </Panel>
  );
}
