import {
  PLACEHOLDER_PNG_BASE64,
  type VfsSnapshot,
  VirtualFileSystem,
  listRegisteredItems,
} from "@mc-studio/bedrock";
import { Box } from "lucide-react";
import { useMemo } from "react";
import { useProjectStore } from "../store/projectStore.js";
import { type VanillaAssets, textureFor, useVanilla } from "../vanilla.js";
import { blockImages } from "./BlockPainter.js";
import { blockInfo, obj, readJson, translation } from "./blockLoot.js";

export interface CatalogEntry {
  name: string;
  icon?: string;
  vanilla?: boolean;
  kind: "item" | "block";
}

let cache:
  | { snapshot: VfsSnapshot; assets?: VanillaAssets; map: Map<string, CatalogEntry> }
  | undefined;

// 物品与方块 ID → 中文名与图标。项目内的定义优先于原版同名条目。
function build(snapshot: VfsSnapshot, assets?: VanillaAssets) {
  const map = new Map<string, CatalogEntry>();
  for (const item of listRegisteredItems(VirtualFileSystem.fromSnapshot(snapshot))) {
    map.set(item.identifier, {
      name: item.displayNameZh || item.displayNameEn || item.identifier,
      icon:
        item.iconBase64 && item.iconBase64 !== PLACEHOLDER_PNG_BASE64 ? item.iconBase64 : undefined,
      kind: "item",
    });
  }
  const atlas = obj(readJson(snapshot, "RP/textures/terrain_texture.json")?.texture_data);
  for (const file of Object.keys(snapshot.files)) {
    if (!/^BP\/blocks\/.+\.json$/i.test(file)) continue;
    const doc = readJson(snapshot, file);
    if (!doc) continue;
    const { identifier, key, components } = blockInfo(doc);
    if (!identifier || map.has(identifier)) continue;
    const images = blockImages(
      snapshot,
      obj(components["minecraft:material_instances"]),
      atlas,
      assets?.textures,
    );
    map.set(identifier, {
      name: translation(snapshot, "zh_CN", key).value || identifier,
      icon: images["*"] ?? images.up,
      kind: "block",
    });
  }
  for (const [id, [name, texture]] of Object.entries(assets?.names ?? {})) {
    const key = "minecraft:" + id;
    if (map.has(key)) continue;
    map.set(key, {
      vanilla: true,
      name,
      icon: texture && assets ? textureFor(assets, snapshot, texture) : undefined,
      kind: "item",
    });
  }
  return map;
}

export function useItemCatalog() {
  const snapshot = useProjectStore((s) => s.snapshot);
  const { assets } = useVanilla();
  return useMemo(() => {
    if (cache?.snapshot === snapshot && cache.assets === assets) return cache.map;
    const map = build(snapshot, assets);
    cache = { snapshot, assets, map };
    return map;
  }, [snapshot, assets]);
}

export function ItemIcon({ id, size = 24 }: { id: string; size?: number }) {
  const entry = useItemCatalog().get(id);
  const style = { width: size, height: size };
  if (entry?.icon)
    return (
      <img
        src={"data:image/png;base64," + entry.icon}
        alt=""
        style={style}
        className="shrink-0 object-contain [image-rendering:pixelated]"
      />
    );
  return <Box size={Math.round(size * 0.75)} style={style} className="shrink-0 text-zinc-500" />;
}

// 图标 + 中文名，ID 作为悬停提示。名称缺失时回退到 ID，方便发现拼写错误。
export function ItemChip({
  id,
  size = 24,
  showId = false,
  className = "",
}: { id: string; size?: number; showId?: boolean; className?: string }) {
  const entry = useItemCatalog().get(id);
  const name = entry?.name ?? id;
  return (
    <span className={"flex min-w-0 items-center gap-2 " + className} title={id}>
      <ItemIcon id={id} size={size} />
      <span className="min-w-0">
        <span className={"block truncate " + (entry ? "" : "text-amber-300")}>{name}</span>
        {showId && <code className="block truncate text-xs text-zinc-400">{id}</code>}
      </span>
    </span>
  );
}
