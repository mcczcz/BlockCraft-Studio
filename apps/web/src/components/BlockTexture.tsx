import { VirtualFileSystem, listTextures } from "@mc-studio/bedrock";
import { Paintbrush } from "lucide-react";
import { importGeometry, modelFiles } from "./entityModel.js";
import { useMemo, useRef, useState } from "react";
import { useProjectStore } from "../store/projectStore.js";
import { useVanilla } from "../vanilla.js";
import { BlockCube, BlockPainter, blockImages } from "./BlockPainter.js";
import { Field } from "./DefinitionForm.js";
import { PngInput } from "./PngInput.js";
import { type Row, blockInfo, isRow, obj, readJson, str, withComponents } from "./blockLoot.js";

const atlasPath = "RP/textures/terrain_texture.json";
const textures = [
  "stone",
  "dirt",
  "cobblestone",
  "diamond_ore",
  "gold_ore",
  "iron_ore",
  "diamond_block",
  "gold_block",
  "glass",
  "glowstone",
  "obsidian",
  "sand",
  "planks_oak",
];
const methods: Record<string, string> = {
  opaque: "不透明",
  alpha_test: "镂空",
  blend: "半透明",
  double_sided: "双面",
};

export function BlockTexture({
  path,
  doc,
  save,
}: { path: string; doc: Row; save: (doc: Row) => void }) {
  const snapshot = useProjectStore((s) => s.snapshot);
  const namespace = useProjectStore((s) => s.namespace);
  const applySnapshot = useProjectStore((s) => s.applySnapshot);
  const { assets } = useVanilla();
  const [error, setError] = useState("");
  const { components } = blockInfo(doc);
  const materials = components["minecraft:material_instances"];
  const faces = obj(materials);
  const face = obj(faces["*"]);
  const texture = str(face.texture);
  const method = str(face.render_method) || "opaque";
  const atlas = readJson(snapshot, atlasPath);
  const data = obj(atlas?.texture_data);
  const images = blockImages(snapshot, faces, data, assets?.textures);
  const [painting, setPainting] = useState<keyof typeof images>();
  const angle = useRef({ x: -26, y: -34 });
  const geometry = components["minecraft:geometry"];
  const model = isRow(geometry) ? str(geometry.identifier) : str(geometry);
  const models = useMemo(() => modelFiles(snapshot, "").models.filter((m) => m.id), [snapshot]);
  function bindModel(identifier: string) {
    return withComponents(doc, {
      "minecraft:geometry": isRow(geometry) ? { ...geometry, identifier } : identifier,
      ...(materials === undefined && {
        "minecraft:material_instances": { "*": { texture: "stone", render_method: "opaque" } },
      }),
    });
  }
  async function uploadModel(file: File) {
    try {
      const content = await file.text();
      const { models: incoming } = importGeometry(content);
      const ids = incoming.map((g) => str(obj(g.description).identifier));
      if (ids.some((id) => !id)) throw new Error("模型缺少 description.identifier。");
      if (new Set(ids).size !== ids.length || models.some((m) => ids.includes(m.id)))
        throw new Error("模型 ID 重复，请直接选择项目模型或先修改标识符。");
      if (useProjectStore.getState().snapshot !== snapshot)
        throw new Error("项目已更改，请重新导入。");
      const target = "RP/models/blocks/" + file.name;
      const vfs = VirtualFileSystem.fromSnapshot(snapshot);
      if (vfs.has(target)) throw new Error("模型文件已存在，请更换文件名。");
      vfs.writeText(target, content);
      vfs.writeJson(path, bindModel(ids[0]!));
      applySnapshot(vfs.toSnapshot());
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }
  const files = listTextures(VirtualFileSystem.fromSnapshot(snapshot));
  function patch(changes: Row) {
    return withComponents(doc, {
      ...(!geometry && { "minecraft:geometry": "minecraft:geometry.full_block" }),
      "minecraft:material_instances": {
        ...faces,
        "*": { render_method: method, ...face, ...changes },
      },
    });
  }
  function bind(file: string, upload?: string) {
    if (upload && useProjectStore.getState().snapshot !== snapshot) {
      setError("读取图片时项目已更改，请重新选择图片。");
      return;
    }
    if (snapshot.files[atlasPath] && !isRow(atlas?.texture_data)) {
      setError("请先修复 terrain_texture.json 的 texture_data。");
      return;
    }
    const vfs = VirtualFileSystem.fromSnapshot(snapshot);
    if (upload && vfs.has(file)) {
      setError("已有同名贴图，可直接选用或改名后上传。");
      return;
    }
    const value = file.slice(3).replace(/\.png$/i, "");
    let key = Object.keys(data).find((k) => obj(data[k]).textures === value);
    if (!key) {
      const stem =
        namespace +
        "_" +
        value
          .split("/")
          .pop()!
          .replace(/[^a-z0-9_]/gi, "_");
      key = stem;
      let n = 2;
      while (key in data) key = stem + "_" + n++;
      vfs.writeJson(atlasPath, {
        resource_pack_name: namespace,
        texture_name: "atlas.terrain",
        padding: 8,
        num_mip_levels: 4,
        ...atlas,
        texture_data: { ...data, [key]: { textures: value } },
      });
    }
    if (upload) vfs.writeBase64(file, upload);
    vfs.writeJson(path, patch({ texture: key }));
    applySnapshot(vfs.toSnapshot());
    setError("");
  }
  return (
    <section className="surface space-y-3">
      <h2 className="font-semibold">模型与材质</h2>
      {(materials === undefined || isRow(materials)) && (!("*" in faces) || isRow(faces["*"])) && (
        <>
          <BlockCube images={images} select={setPainting} angle={angle} />
          <p className="text-xs text-zinc-400">
            拖动旋转立方体，点击任意面单独绘制。
            {model && model !== "minecraft:geometry.full_block" && "自定义模型仅展示立方体材质。"}
          </p>
          <button type="button" className="action primary w-full" onClick={() => setPainting("*")}>
            <Paintbrush size={16} />
            绘制方块贴图
          </button>
          {painting && (
            <BlockPainter
              path={path}
              doc={doc}
              initial={painting}
              images={images}
              close={() => setPainting(undefined)}
            />
          )}
        </>
      )}
      <Field label="绑定项目模型">
        <select className="control" value={model} onChange={(e) => save(bindModel(e.target.value))}>
          {!models.some((m) => m.id === model) && model !== "minecraft:geometry.full_block" && (
            <option disabled value={model}>
              {model || "请选择模型"}
            </option>
          )}
          <option value="minecraft:geometry.full_block">完整方块</option>
          {models.map((m) => (
            <option key={m.path + m.index} value={m.id}>
              {m.id} · {m.path}
            </option>
          ))}
        </select>
      </Field>
      <label className="action ghost-outline w-full cursor-pointer">
        导入并绑定 .geo.json
        <input
          type="file"
          className="sr-only"
          accept=".geo.json,.json"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void uploadModel(file);
          }}
        />
      </label>
      <p className="text-xs text-zinc-400">
        多模型文件默认绑定第一个，可在上方切换。缺少材质时先用石头贴图。
      </p>
      <Field label="几何模型 ID">
        <input
          className="control"
          value={model}
          placeholder="minecraft:geometry.full_block"
          onChange={(e) => save(bindModel(e.target.value))}
        />
      </Field>
      {(materials !== undefined && !isRow(materials)) || ("*" in faces && !isRow(faces["*"])) ? (
        <p className="text-sm text-amber-300">请在 JSON 中编辑此材质引用。</p>
      ) : (
        <>
          <Field label="默认贴图键">
            <input
              className="control"
              list="terrain-keys"
              placeholder="stone"
              value={texture}
              onChange={(e) => save(patch({ texture: e.target.value }))}
            />
            <datalist id="terrain-keys">
              {[...new Set([...Object.keys(data), ...textures])].map((key) => (
                <option key={key} value={key} />
              ))}
            </datalist>
          </Field>
          <Field label="渲染方式">
            <select
              className="control"
              value={method}
              onChange={(e) => save(patch({ render_method: e.target.value }))}
            >
              {!methods[method] && <option value={method}>{method}</option>}
              {Object.entries(methods).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </Field>
          {!!files.length && (
            <select
              aria-label="选择项目贴图"
              className="control w-full"
              value=""
              onChange={(e) => bind(e.target.value)}
            >
              <option value="" disabled>
                选择项目贴图…
              </option>
              {files.map((file) => (
                <option key={file} value={file}>
                  {file.slice(12)}
                </option>
              ))}
            </select>
          )}
          <PngInput
            label="上传 PNG 并绑定"
            onLoad={(png, name) => {
              if (!/^[a-z0-9_-]+$/.test(name))
                return setError("贴图名仅支持小写字母、数字、下划线和短横线。");
              bind("RP/textures/blocks/" + name + ".png", png);
            }}
          />
          {error && (
            <p role="alert" className="text-xs text-red-300">
              {error}
            </p>
          )}
        </>
      )}
    </section>
  );
}
