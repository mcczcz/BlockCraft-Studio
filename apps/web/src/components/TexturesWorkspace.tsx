import { PLACEHOLDER_PNG_BASE64, textureUsers } from "@mc-studio/bedrock";
import { ImageIcon, Upload } from "lucide-react";
import { useMemo, useState } from "react";
import { useProjectStore } from "../store/projectStore.js";
import type { WorkspaceProps } from "../workspace.js";
import { LibraryHeader, ResourceCard } from "./ResourceLibrary.js";
import { PixelEditor } from "./PixelEditor.js";
import { TexturePanel } from "./TexturePanel.js";
import { VanillaButton } from "./VanillaPicker.js";

export function TexturesWorkspace({ paths, section, navigate }: WorkspaceProps) {
  const snapshot = useProjectStore((s) => s.snapshot);
  const selectedPath = useProjectStore((s) => s.selectedPath);
  const references = useProjectStore((s) => s.references);
  const [query, setQuery] = useState("");
  const [upload, setUpload] = useState(false);
  const usage = useMemo(() => {
    const counts = new Map<string, number>();
    for (const node of references.nodes.values())
      if (node.kind === "texture" && node.path)
        counts.set(node.path, textureUsers(references, node).size);
    return counts;
  }, [references]);
  const visible = paths.filter((p) => p.toLowerCase().includes(query.trim().toLowerCase()));
  const path =
    section === "edit" && selectedPath && paths.includes(selectedPath) ? selectedPath : undefined;
  const image = path ? snapshot.files[path] : undefined;
  function close() {
    navigate("textures");
  }
  function saved() {
    setQuery("");
    close();
  }
  return (
    <div className="min-w-0 flex-1 overflow-y-auto">
      <div className="page @container space-y-5">
        <LibraryHeader
          kind="textures"
          count={paths.length}
          query={query}
          setQuery={setQuery}
          navigate={navigate}
          placeholder="搜索文件名或路径"
        >
          <VanillaButton kind="textures" onOpen={() => navigate("textures", "edit")} />
          <button
            type="button"
            className="action border border-ink/12"
            onClick={() => setUpload(true)}
          >
            <Upload size={16} />
            上传 PNG
          </button>
        </LibraryHeader>
        {!visible.length && (
          <div className="mt-5 flex flex-col items-center gap-3 rounded-xl border border-dashed border-ink/10 px-4 py-16 text-center text-zinc-400">
            <ImageIcon size={36} />
            {paths.length ? "没有匹配的 PNG 贴图。" : "新建一张透明画布，或上传 PNG 开始绘制。"}
          </div>
        )}
        <div className="grid grid-cols-2 gap-3 @lg:grid-cols-3 @3xl:grid-cols-4 @5xl:grid-cols-5">
          {visible.map((p) => {
            const entry = snapshot.files[p];
            if (entry?.kind !== "binary") return null;
            const placeholder = entry.base64 === PLACEHOLDER_PNG_BASE64;
            return (
              <ResourceCard
                key={p}
                kind="textures"
                title={p.split("/").at(-1)!}
                path={p}
                navigate={navigate}
              >
                <span className="alpha-board relative grid h-36 place-items-center">
                  {placeholder ? (
                    <ImageIcon size={30} className="text-zinc-500" />
                  ) : (
                    <img
                      loading="lazy"
                      alt=""
                      src={"data:image/png;base64," + entry.base64}
                      className="size-24 object-contain [image-rendering:pixelated]"
                    />
                  )}
                </span>
                <span className="block p-3">
                  <span className="block truncate font-medium">{p.split("/").at(-1)}</span>
                  <span className="mt-1 block truncate text-xs text-zinc-400">
                    {placeholder ? "占位图 · " : ""}
                    {usage.get(p) ?? 0} 件物品引用
                  </span>
                </span>
              </ResourceCard>
            );
          })}
        </div>
      </div>
      {upload && (
        <TexturePanel
          initialUpload
          onClose={() => setUpload(false)}
          onSaved={() => {
            setUpload(false);
            setQuery("");
          }}
        />
      )}
      {(section === "create" || image?.kind === "binary") && (
        <PixelEditor
          key={path ?? "new"}
          path={path}
          source={image?.kind === "binary" ? image.base64 : undefined}
          shared={path ? usage.get(path) : 0}
          onClose={close}
          onSaved={saved}
        />
      )}
    </div>
  );
}
