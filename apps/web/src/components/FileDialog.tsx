import { AnalysisNotice } from "./AnalysisNotice.js";
import type { VfsEntry } from "@mc-studio/bedrock";
import { AlertTriangle, FileUp, Folder } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useProjectStore } from "../store/projectStore.js";
import { Panel } from "./Panel.js";
import {
  type FileRequest,
  baseName,
  parentPath,
  copyName,
  within,
  readUpload,
  changeFiles,
} from "./fileOperations.js";

const titles = {
  file: "新建文件",
  folder: "新建文件夹",
  rename: "重命名",
  move: "移动到",
  copy: "复制到",
  delete: "删除",
  import: "导入文件",
};

const commonDirs = [
  "BP/items",
  "BP/blocks",
  "BP/entities",
  "BP/spawn_rules",
  "BP/features",
  "BP/feature_rules",
  "BP/biomes",
  "BP/animation_controllers",
  "BP/animations",
  "BP/recipes",
  "BP/loot_tables",
  "BP/functions",
  "BP/scripts",
  "BP/item_catalog",
  "BP/dialogue",
  "BP/cameras/presets",
  "BP/shapes",
  "BP/texts",
  "RP/textures/items",
  "RP/textures/blocks",
  "RP/textures/entity",
  "RP/models/entity",
  "RP/entity",
  "RP/animations",
  "RP/animation_controllers",
  "RP/render_controllers",
  "RP/attachables",
  "RP/particles",
  "RP/fogs",
  "RP/atmospherics",
  "RP/lighting",
  "RP/color_grading",
  "RP/water",
  "RP/block_culling",
  "RP/ui",
  "RP/items",
  "RP/materials",
  "RP/models/blocks",
  "BP/dimensions",
  "BP/worldgen/structures",
  "BP/worldgen/structure_sets",
  "BP/worldgen/template_pools",
  "BP/worldgen/processors",
  "RP/biomes",
  "RP/texts",
  "RP/sounds",
];

interface Props {
  request: FileRequest;
  folders: string[];
  resourcesOnly: boolean;
  onDone: (result: ReturnType<typeof changeFiles>, reveal: string) => void;
  onClose: () => void;
}

export function FileDialog({ request, folders, resourcesOnly, onDone, onClose }: Props) {
  const snapshot = useProjectStore((s) => s.snapshot);
  const references = useProjectStore((s) => s.references);
  const ready = useProjectStore((s) => s.analysisStatus === "ready");
  const { action, path } = request;
  const creating = action === "file" || action === "folder" || action === "import";
  const isDir = folders.includes(path);
  const deleting = action === "delete";
  const uploading = action === "import";
  const original = baseName(path);
  const initialDir = creating ? path : parentPath(path);
  const [directory, setDirectory] = useState(
    request.destination ??
      (within(initialDir, "BP") || within(initialDir, "RP") ? initialDir : "BP"),
  );
  const [name, setName] = useState(
    creating
      ? ""
      : action === "copy" && !request.destination
        ? copyName(original, isDir)
        : original,
  );
  const [uploads, setUploads] = useState(request.uploads ?? []);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const filename = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const input = filename.current;
    if (!input) return;
    input.focus();
    const dot = input.value.lastIndexOf(".");
    input.setSelectionRange(0, !isDir && dot > 0 ? dot : input.value.length);
  }, [isDir]);
  const target = uploading ? directory : directory + "/" + name;
  const affected = creating ? [] : Object.keys(snapshot.files).filter((p) => within(p, path));
  const incoming = new Set(
    affected.flatMap((p) =>
      (references.byPath.get(p) ?? [])
        .flatMap((node) => node.incoming.map((link) => references.nodes.get(link.from)?.path))
        .filter((source) => source && !within(source, path)),
    ),
  );
  const allowed = (dir: string) =>
    (within(dir, "RP") || (!resourcesOnly && within(dir, "BP"))) &&
    (creating || !isDir || !within(dir, path));
  const available = folders.filter(allowed);
  const suggestions = commonDirs.filter((dir) => allowed(dir) && !folders.includes(dir));
  const bpSuggestions = suggestions.filter((dir) => within(dir, "BP"));
  const rpSuggestions = suggestions.filter((dir) => within(dir, "RP"));
  const analyzing = !ready && !creating && action !== "copy" && affected.length > 0;
  const unchanged = !creating && !deleting && target === path;

  async function submit() {
    if (analyzing) return;
    setError("");
    setBusy(true);
    try {
      if (action === "rename" && name.includes("/"))
        throw new Error("重命名只能输入名称，调整目录请使用移动。");
      const entries = await Promise.all(
        uploads.map(
          async (file): Promise<[string, VfsEntry]> => [file.name, await readUpload(file)],
        ),
      );
      if (snapshot !== useProjectStore.getState().snapshot)
        throw new Error("项目内容已更新，请重新确认操作。");
      const result = changeFiles(snapshot, folders, request, target, entries, resourcesOnly);
      onDone(result, deleting ? parentPath(path) : (result.open ?? target));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  }
  return (
    <Panel
      layout="confirm"
      title={titles[action]}
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <form
        className="grid gap-4 p-4 text-sm"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        {!creating && (
          <div className="min-w-0 rounded-lg bg-ink/5 p-3">
            <code className="block break-all text-xs text-zinc-200">{path}</code>
            {isDir && <p className="mt-1 text-xs text-zinc-400">包含 {affected.length} 个文件</p>}
          </div>
        )}
        {deleting ? (
          <p>确定删除{isDir ? "此文件夹及其全部内容" : "此文件"}吗？</p>
        ) : (
          <>
            {action !== "rename" && (
              <label className="grid min-w-0 gap-1.5 text-zinc-300">
                目标目录
                <select
                  className="control w-full"
                  value={directory}
                  onChange={(e) => setDirectory(e.target.value)}
                >
                  {available.map((dir) => (
                    <option key={dir} value={dir}>
                      {dir}
                    </option>
                  ))}
                  {bpSuggestions.length > 0 && (
                    <optgroup label="行为包常用目录 (BP) · 自动创建">
                      {bpSuggestions.map((dir) => (
                        <option key={dir} value={dir}>
                          {dir}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {rpSuggestions.length > 0 && (
                    <optgroup label="资源包常用目录 (RP) · 自动创建">
                      {rpSuggestions.map((dir) => (
                        <option key={dir} value={dir}>
                          {dir}
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
              </label>
            )}
            {uploading ? (
              <div className="grid min-w-0 gap-2">
                <input
                  ref={picker}
                  hidden
                  type="file"
                  multiple
                  onChange={(e) => {
                    setUploads(Array.from(e.target.files ?? []));
                    e.target.value = "";
                  }}
                />
                <button
                  type="button"
                  className="action ghost-outline"
                  onClick={() => picker.current?.click()}
                >
                  <FileUp size={16} />
                  {uploads.length ? "重新选择" : "选择本机文件"}
                </button>
                <ul className="max-h-36 overflow-auto text-xs text-zinc-300">
                  {uploads.map((file, i) => (
                    <li key={file.name + i} className="break-all py-1">
                      {file.name}
                    </li>
                  ))}
                </ul>
                <span className="text-xs text-zinc-400">
                  同名文件不会被覆盖。整个模组请用顶部的导入功能。
                </span>
              </div>
            ) : (
              <label className="grid min-w-0 gap-1.5 text-zinc-300">
                {action === "folder" || (!creating && isDir) ? "文件夹名称" : "文件名（含扩展名）"}
                <input
                  className="control w-full font-mono"
                  required
                  spellCheck={false}
                  autoComplete="off"
                  ref={filename}
                  placeholder={action === "folder" ? "例如 textures/items" : "例如 ruby.json"}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
                {creating && (
                  <span className="text-xs text-zinc-400">
                    用 / 创建多级目录。
                    {action === "folder" && "空目录只保留在此浏览器，加入文件后随项目同步。"}
                  </span>
                )}
              </label>
            )}
            {!uploading && name && (
              <div className="flex min-w-0 items-start gap-2 text-xs text-emerald-300">
                <Folder size={14} className="shrink-0" />
                <code className="break-all">{target}</code>
              </div>
            )}
          </>
        )}
        {!creating && affected.length > 0 && (
          <div className="flex min-w-0 gap-2 rounded-lg bg-amber-400/8 p-3 text-xs leading-relaxed text-amber-300">
            <AlertTriangle size={15} className="mt-0.5 shrink-0" />
            <div className="break-all">
              {action === "copy" ? (
                "复制会保留原标识符，创建后请检查是否重复。"
              ) : (
                <>
                  {analyzing ? <AnalysisNotice /> : incoming.size > 0 && (
                    <p>
                      已识别到 {incoming.size} 个引用文件，包括{" "}
                      {Array.from(incoming).slice(0, 2).join("、")}。
                    </p>
                  )}
                  此操作不会自动更新其他文件中的路径引用。
                </>
              )}
            </div>
          </div>
        )}
        {error && (
          <p role="alert" className="break-all text-sm text-red-300">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" className="action" disabled={busy} onClick={onClose}>
            取消
          </button>
          <button
            type="submit"
            className={deleting ? "action danger border border-red-400/30" : "action primary"}
            disabled={busy || analyzing || unchanged || (uploading && !uploads.length)}
          >
            {busy
              ? "处理中…"
              : deleting
                ? "确认删除"
                : uploading && uploads.length
                  ? "导入 " + uploads.length + " 个文件"
                  : titles[action]}
          </button>
        </div>
      </form>
    </Panel>
  );
}
