import { useMemo } from "react";
import { useProjectStore } from "../store/projectStore.js";
import { PackLines } from "./PackLines.js";
import { JsonTreeEditor } from "./JsonTreeEditor.js";
import {
  packFields,
  arrayFiles,
  editDocument,
  projectAudio,
  resourceChoices,
} from "./packDefinitions.js";
import { field, map, type PackKind, type Suggestions } from "./packFields.js";
import { obj, type Row } from "./blockLoot.js";

export function ManifestNotice() {
  return (
    <p className="rounded-lg border border-amber-400/20 bg-amber-400/[0.06] px-3 py-2 text-xs text-amber-300">
      修改 UUID 或版本后，请同步检查另一包的依赖。
    </p>
  );
}

type PackEditorProps = { kind: PackKind; path: string; doc: Row };

export function PackGuiEditor(props: PackEditorProps) {
  if (props.kind === "functions" || props.kind === "behavior_texts")
    return <PackLines path={props.path} source={String(props.doc.source)} />;
  return (
    <div className="page max-w-5xl space-y-4">
      {props.kind === "manifests" && <ManifestNotice />}
      <PackFieldsEditor {...props} />
    </div>
  );
}

export function PackFieldsEditor({ kind, path, doc }: PackEditorProps) {
  const paths = useProjectStore((s) => s.paths);
  const client = /^RP\//i.test(path);
  const audio = useMemo(
    () => (kind === "sound_definitions" ? projectAudio(paths) : []),
    [paths, kind],
  );
  const schema = packFields(kind, client, doc);
  const spec = /\/_global_variables\.json$/i.test(path)
    ? map("界面全局变量", field("变量值", ""), { prefix: "$" })
    : arrayFiles.has(kind)
      ? schema.fields!.__array!
      : schema;
  const value = arrayFiles.has(kind) ? doc.__array : doc;
  const cache = new Map<Suggestions, string[]>();
  function choices(type: Suggestions, keys: (string | number)[]) {
    if (type === "audio") return audio.map((a) => a.name);
    if (type === "states")
      return Object.keys(obj(obj(obj(doc.animation_controllers)[String(keys[1])]).states));
    if (type === "bones") {
      const geo = doc["minecraft:geometry"];
      const bones = Array.isArray(geo) && obj(geo[Number(keys[1])]).bones;
      return Array.isArray(bones) ? bones.map((b) => String(obj(b).name ?? "")) : [];
    }
    if (!cache.has(type))
      cache.set(type, resourceChoices(useProjectStore.getState().snapshot.files, type));
    return cache.get(type)!;
  }
  return (
    <JsonTreeEditor
      spec={spec}
      value={value}
      choices={choices}
      audio={audio}
      update={(keys, next) => {
        const store = useProjectStore.getState();
        const file = store.snapshot.files[path];
        if (file?.kind === "text")
          store.updateTextFile(path, editDocument(file.content, keys, next));
      }}
    />
  );
}
