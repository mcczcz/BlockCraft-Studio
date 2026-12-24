import {
  bindItemTexture,
  PLACEHOLDER_PNG_BASE64,
  VirtualFileSystem,
  writeTexture,
  type BedrockManifest,
  type ValidationIssue,
  type VfsSnapshot,
} from "@mc-studio/bedrock";
import { parseDependencies, readDraft } from "./Dependencies.js";
import { isRow, obj, readJson, str } from "./blockLoot.js";

const categories: Record<string, string> = {
  JSON_SYNTAX: "JSON 语法",
  MANIFEST_SCHEMA: "包清单",
  MISSING_MANIFEST: "包清单",
  BP_RP_UNLINKED: "包依赖",
  BP_RP_VERSION: "包依赖",
  ITEM_SCHEMA: "物品结构",
  ITEM_COMPONENT: "物品组件",
  DUPLICATE_IDENTIFIER: "重复标识符",
  DUPLICATE_RECIPE: "重复标识符",
  MISSING_TEXTURE_FILE: "物品贴图",
  MISSING_ICON_MAPPING: "物品贴图",
  MISSING_LANGUAGE_REFERENCE: "名称翻译",
  EXTERNAL_REFERENCE: "外部引用",
};
export function issueCategory(issue: ValidationIssue) {
  return categories[issue.code] ?? "资源引用";
}

export function quickFixLabel(code: string) {
  switch (code) {
    case "BP_RP_UNLINKED": return "关联资源包";
    case "BP_RP_VERSION": return "同步依赖版本";
    case "MISSING_TEXTURE_FILE":
    case "MISSING_ICON_MAPPING": return "创建并绑定占位图";
  }
}

function checkManifest(snapshot: VfsSnapshot, path: string) {
  const manifest = readJson(snapshot, path);
  const header = manifest?.header;
  if (!isRow(header) || !str(header.uuid).trim() || !Array.isArray(header.version) ||
      header.version.length !== 3 || !header.version.every((n) => Number.isInteger(n) && n >= 0)) {
    throw new Error(`请先修复 ${path}，确认 header.uuid 和 header.version 格式正确。`);
  }
  const deps = manifest?.dependencies;
  if (deps === undefined) return;
  if (!Array.isArray(deps) || !deps.every((dep) => {
    if (!isRow(dep)) return false;
    const pack = !!str(dep.uuid).trim() && dep.module_name === undefined;
    const module = !!str(dep.module_name).trim() && dep.uuid === undefined;
    const version = dep.version;
    return (pack || module) && (Array.isArray(version)
      ? version.length === 3 && version.every((n) => Number.isInteger(n) && n >= 0)
      : !!str(version).trim());
  })) {
    throw new Error(`请先修复 ${path} 的 dependencies 数组，检查每项依赖的标识和版本。`);
  }
}

export function proposeFix(snapshot: VfsSnapshot, namespace: string, issue: ValidationIssue) {
  const vfs = VirtualFileSystem.fromSnapshot(snapshot);
  if (issue.code === "BP_RP_UNLINKED" || issue.code === "BP_RP_VERSION") {
    checkManifest(snapshot, "BP/manifest.json");
    checkManifest(snapshot, "RP/manifest.json");
    const { BP, RP } = readDraft(vfs);
    const manifest = vfs.readJson<BedrockManifest>("BP/manifest.json")!;
    const linked = BP.rows.find((row) => !row.module && row.id.toLowerCase() === RP.uuid.toLowerCase());
    if (RP.rows.some((row) => !row.module && row.id.toLowerCase() === BP.uuid.toLowerCase()))
      throw new Error("资源包已反向依赖行为包，请在项目设置中检查依赖关系。");
    if (linked && BP.rows.some((row) => row !== linked && !row.module && row.id.toLowerCase() === RP.uuid.toLowerCase()))
      throw new Error("资源包依赖重复，请先在项目设置中处理。");
    // Validate only the target dependency. Other modules may use their own version formats.
    const row = { ...linked, module: false, id: RP.uuid, version: RP.version };
    const dependencies = parseDependencies({ BP: { ...BP, rows: [row], changed: true }, RP }).BP!;
    const index = linked ? BP.rows.indexOf(linked) : BP.rows.length;
    manifest.dependencies ??= [];
    manifest.dependencies[index] = dependencies[0]!;
    vfs.writeJson("BP/manifest.json", manifest);
  } else if (issue.code === "MISSING_TEXTURE_FILE" || issue.code === "MISSING_ICON_MAPPING") {
    const atlasPath = "RP/textures/item_texture.json";
    const atlas = readJson(snapshot, atlasPath);
    if (vfs.has(atlasPath) && !atlas) throw new Error("请先修复 item_texture.json 的 JSON 格式。");
    if (atlas && !isRow(atlas.texture_data))
      throw new Error("请先修复 item_texture.json 的 texture_data。");
    const base = issue.path.split("/").pop()!.replace(/\.json$/i, "").toLowerCase().replace(/[^a-z0-9_-]/g, "_") || "item";
    let name = base;
    let n = 2;
    const reserved = new Set(vfs.listFiles("RP/textures/").map((file) => file.toLowerCase()));
    for (const mapping of Object.values(obj(obj(atlas).texture_data))) {
      const textures = obj(mapping).textures;
      for (const entry of Array.isArray(textures) ? textures : [textures]) {
        const relative = str(entry) || str(obj(entry).path);
        if (relative) reserved.add(`rp/${relative.toLowerCase().replace(/\.png$/, "")}.png`);
      }
    }
    while (reserved.has(`rp/textures/items/${name}.png`)) name = `${base}_${n++}`;
    const file = writeTexture(vfs, name, PLACEHOLDER_PNG_BASE64);
    bindItemTexture(vfs, namespace, issue.path, file);
  } else {
    throw new Error("此问题需要手动处理。");
  }
  return { before: snapshot, after: vfs.toSnapshot() };
}
