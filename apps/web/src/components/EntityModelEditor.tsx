import { lazy, Suspense, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Bone as BoneIcon,
  Box,
  Boxes,
  Clapperboard,
  Copy,
  Plus,
  Redo2,
  Trash2,
  Undo2,
  Upload,
} from "lucide-react";
import { useProjectStore } from "../store/projectStore.js";
import { useUnsavedDraft } from "../store/draftGuard.js";
import { obj, str } from "./blockLoot.js";
import { Panel } from "./Panel.js";
import { PngInput } from "./PngInput.js";
import { IconButton } from "./PixelLayers.js";
import { Coordinates, ModelUV } from "./ModelUV.js";
import {
  type Bone,
  type Cube,
  type Model,
  type Selection,
  type Files,
  type V2,
  type V3,
  center,
  geometry,
  importGeometry,
  modelFiles,
  saveModel,
  starterTexture,
  template,
  zero,
} from "./entityModel.js";

const Viewport = lazy(() =>
  import("./ModelViewport.js").then((m) => ({ default: m.ModelViewport })),
);
const AnimationEditor = lazy(() => import("./AnimationEditor.js"));
const labels: Record<string, string> = {
  body: "身体",
  head: "头部",
  front_left: "左前腿",
  front_right: "右前腿",
  back_left: "左后腿",
  back_right: "右后腿",
};
type Step = { model: Model; selection: Selection; replaced: boolean };
function first(model: Model): Step {
  const index = model.geo.bones.findIndex((b) => b.cubes?.length);
  return { replaced: false, model, selection: index < 0 ? { bone: 0 } : { bone: index, cube: 0 } };
}
function initial(files: Files) {
  const { file, nextId, png } = files;
  const texture = png ?? starterTexture();
  let error = "";
  if (file) {
    try {
      return {
        step: first({
          geo: geometry(file.list[file.index]),
          texture,
          version: str(file.doc.format_version) || "1.12.0",
        }),
        error,
      };
    } catch (e) {
      error = String(e) + " 当前显示示例。请另选模板或导入模型，原文件会保留。";
    }
  }
  return { step: first({ geo: template(nextId, true), texture, version: "1.12.0" }), error };
}

export function EntityAppearance({ identifier }: { identifier: string }) {
  const snapshot = useProjectStore((s) => s.snapshot);
  const files = useMemo(() => modelFiles(snapshot, identifier), [snapshot, identifier]);
  const [opened, setOpened] = useState<Files>();
  const [animating, setAnimating] = useState<Files>();
  const model = files.file;
  return (
    <section className="surface space-y-3">
      <h2 className="font-semibold">外观与模型</h2>
      <div className="flex items-center gap-3">
        {files.png ? (
          <img
            className="alpha-board size-12 rounded-lg object-contain [image-rendering:pixelated]"
            src={"data:image/png;base64," + files.png}
            alt="默认贴图"
          />
        ) : (
          <Boxes size={32} className="shrink-0 text-emerald-300" />
        )}
        <p className="break-all text-xs leading-5 text-zinc-400">
          {model ? model.id : "从小动物或单个方块开始，也可以导入基岩版 .geo.json 文件。"}
        </p>
      </div>
      <button type="button" className="action primary w-full" onClick={() => setOpened(files)}>
        <Box size={16} />
        {model ? "编辑实体模型" : "新建或导入模型"}
      </button>
      {opened && <Editor files={opened} close={() => setOpened(undefined)} />}
      <div className="space-y-2 border-t border-ink/10 pt-3">
        <button
          type="button"
          className="action ghost-outline w-full"
          disabled={!model}
          onClick={() => setAnimating(files)}
        >
          <Clapperboard size={16} />
          编辑骨骼动画
        </button>
        <p className="text-xs leading-5 text-zinc-400">
          {model
            ? "用时间轴制作动作，设置实体在何时播放。"
            : "先保存并绑定模型，即可制作点头、行走等动作。"}
        </p>
      </div>
      {animating && (
        <Suspense fallback={<p className="text-xs">正在加载动画编辑器…</p>}>
          <AnimationEditor
            files={animating}
            labels={labels}
            close={() => setAnimating(undefined)}
          />
        </Suspense>
      )}
    </section>
  );
}

function Editor({ files, close }: { files: Files; close: () => void }) {
  const [start] = useState(() => initial(files));
  const [error, setError] = useState(start.error);
  const [current, setCurrent] = useState(start.step);
  const [past, setPast] = useState<Step[]>([]);
  const [future, setFuture] = useState<Step[]>([]);
  const [reset, setReset] = useState(0);
  const [imported, setImported] = useState<ReturnType<typeof importGeometry>>();
  const [rename, setRename] = useState<string>();
  const lastKey = useRef<string | undefined>(undefined);
  const { model, selection: s } = current;
  const { geo, texture } = model;
  const { bones, description } = geo;
  const bone = bones[s.bone];
  const cube = s.cube === undefined ? undefined : bone?.cubes?.[s.cube];
  const { texture_width: width, texture_height: height } = description;
  const changed = model !== start.step.model;
  useUnsavedDraft(changed);
  const textures = useMemo(
    () => Object.keys(files.snapshot.files).filter((p) => /^RP\/textures\/.+\.png$/i.test(p)),
    [files],
  );
  const hasCubes = bones.some((b) => b.cubes?.length);
  const supported = !start.error || current.replaced;
  function select(selection: Selection) {
    setCurrent({ ...current, selection });
    setRename(undefined);
  }
  function commit(next: Model, selection = s, key?: string, replaced = current.replaced) {
    if (!key || key !== lastKey.current) setPast([...past.slice(-39), current]);
    lastKey.current = key;
    setFuture([]);
    setCurrent({ model: next, selection, replaced });
    setError("");
    setRename(undefined);
  }
  function travel(redo: boolean) {
    const next = (redo ? future : past).at(-1);
    if (!next) return;
    setPast(redo ? [...past, current] : past.slice(0, -1));
    setFuture(redo ? future.slice(0, -1) : [...future, current]);
    setCurrent(next);
    lastKey.current = undefined;
    setRename(undefined);
    setError("");
    if (
      next.model.geo.description.identifier !== description.identifier ||
      next.model.geo.bones.length !== bones.length
    )
      setReset(reset + 1);
  }
  function replace(next: Model) {
    commit(next, first(next).selection, undefined, true);
    setReset(reset + 1);
    setImported(undefined);
  }
  function load(value: unknown, version: string) {
    try {
      const shape = geometry(value);
      replace({
        geo: { ...shape, description: { ...shape.description, identifier: files.nextId } },
        version,
        texture,
        texturePath: model.texturePath,
      });
    } catch (e) {
      setError(String(e));
    }
  }
  function patchBones(next: Bone[], selection = s, key?: string) {
    commit({ ...model, geo: { ...geo, bones: next } }, selection, key);
  }
  function editBone(patch: Partial<Bone>, selection = s, key?: string) {
    const next = [...bones];
    next[s.bone] = { ...bone!, ...patch };
    patchBones(next, selection, key);
  }
  function editCube(patch: Partial<Cube>, key?: string) {
    const cubes = [...bone!.cubes!];
    cubes[s.cube!] = { ...cube!, ...patch };
    editBone({ cubes }, s, key);
  }
  function addBone() {
    let i = 1;
    while (bones.some((b) => b.name === "bone_" + i)) i++;
    const pivot = cube ? center(cube) : (bone?.pivot ?? ([0, 4, 0] as V3));
    patchBones([...bones, { name: "bone_" + i, parent: bone?.name, pivot, cubes: [] }], {
      bone: bones.length,
    });
  }
  function addCube(copy = false) {
    const cubes = [...(bone?.cubes ?? [])];
    const [x, y, z] = bone?.pivot ?? zero;
    const part: Cube =
      copy && cube
        ? structuredClone(cube)
        : { origin: [x - 2, y, z - 2], size: [4, 4, 4], uv: [0, 0] };
    if (copy && cube) {
      part.origin[0] += part.size[0] + 1;
      if (part.pivot) part.pivot[0] += part.size[0] + 1;
    } else if (cubes.length) {
      part.origin[1] = Math.max(...cubes.map((c) => c.origin[1] + c.size[1]));
    }
    editBone({ cubes: [...cubes, part] }, { bone: s.bone, cube: cubes.length });
  }
  function remove() {
    if (!bone) return;
    if (cube) editBone({ cubes: bone.cubes!.filter((_, i) => i !== s.cube) }, { bone: s.bone });
    else if (window.confirm("删除骨骼 " + bone.name + " 和它的方块？子骨骼会保留并上移一级。")) {
      patchBones(
        bones
          .filter((b) => b !== bone)
          .map((b) => (b.parent === bone.name ? { ...b, parent: bone.parent } : b)),
        { bone: 0 },
      );
    }
  }
  function renameBone() {
    const name = rename?.trim();
    if (!name || !/^[\w.-]+$/.test(name) || bones.some((b) => b !== bone && b.name === name)) {
      setError("骨骼名不能重复，请使用字母、数字、点、下划线或短横线。");
      return;
    }
    patchBones(
      bones.map((b) =>
        b === bone ? { ...b, name } : b.parent === bone!.name ? { ...b, parent: name } : b,
      ),
    );
  }
  function validParent(b: Bone) {
    let current: Bone | undefined = b;
    while (current) {
      if (current === bone) return false;
      const parent: string | undefined = current.parent;
      current = parent ? bones.find((v) => v.name === parent) : undefined;
    }
    return true;
  }
  function tree(parent?: string, depth = 0): ReactNode {
    return bones.map((b, i) => {
      if ((b.parent || undefined) !== parent) return null;
      return (
        <div
          key={b.name}
          style={{ paddingLeft: depth ? 10 : 0 }}
          className={depth ? "ml-1 border-l border-ink/10" : ""}
        >
          <button
            type="button"
            className="action w-full justify-start px-1 text-xs"
            aria-pressed={s.bone === i && !cube}
            title={b.name}
            onClick={() => select({ bone: i })}
          >
            <BoneIcon size={14} />
            <span className="truncate">{labels[b.name] ?? b.name}</span>
          </button>
          {b.cubes?.map((c, j) => (
            <button
              key={j}
              type="button"
              className="action w-full justify-start pl-4 text-xs"
              aria-pressed={s.bone === i && s.cube === j}
              onClick={() => select({ bone: i, cube: j })}
            >
              <Box size={13} />
              <span className="truncate">
                方块 {j + 1} · {c.size.join("×")}
              </span>
            </button>
          ))}
          {tree(b.name, depth + 1)}
        </div>
      );
    });
  }
  function cancel() {
    if (!changed || window.confirm("放弃尚未保存的模型修改？")) close();
  }
  function save() {
    try {
      const state = useProjectStore.getState();
      if (state.snapshot !== files.snapshot) throw new Error("项目已变更，请重新打开模型。");
      state.applySnapshot(saveModel(files, model));
      close();
    } catch (e) {
      setError(String(e));
    }
  }
  return (
    <Panel layout="editor" title={"实体模型 · " + files.identifier} onClose={cancel}>
      <div className="flex shrink-0 flex-wrap items-center gap-1 border-b border-ink/10 p-2">
        <IconButton
          icon={Undo2}
          label="撤销"
          disabled={!past.length}
          onClick={() => travel(false)}
        />
        <IconButton
          icon={Redo2}
          label="重做"
          disabled={!future.length}
          onClick={() => travel(true)}
        />
        <select
          className="control max-w-44"
          aria-label="新建或选用项目模型"
          value=""
          onChange={(e) => {
            const v = e.target.value;
            if (v === "animal" || v === "cube")
              replace({
                geo: template(files.nextId, v === "animal"),
                texture: starterTexture(),
                version: "1.12.0",
              });
            else {
              const f = files.models[Number(v)]!;
              load(f.list[f.index], str(f.doc.format_version) || "1.12.0");
            }
          }}
        >
          <option value="" disabled>
            新建或选用模型
          </option>
          <option value="animal">小动物 · 入门示例</option>
          <option value="cube">单个方块</option>
          {files.models.map((f, i) => (
            <option key={i} value={i}>
              {f.id}
            </option>
          ))}
        </select>
        <label className="action ghost-outline relative overflow-hidden">
          <Upload size={15} />
          导入模型
          <input
            className="absolute inset-0 w-full cursor-pointer opacity-0"
            type="file"
            accept=".json,.geo.json"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (!f) return;
              try {
                const source = importGeometry(await f.text());
                if (source.models.length === 1) load(source.models[0], source.version);
                else setImported(source);
              } catch (err) {
                setError(String(err));
              }
            }}
          />
        </label>
        {imported && (
          <select
            aria-label="选择导入的模型"
            className="control max-w-52"
            value=""
            onChange={(e) => load(imported.models[Number(e.target.value)], imported.version)}
          >
            <option value="" disabled>
              选择文件中的模型
            </option>
            {imported.models.map((m, i) => (
              <option key={i} value={i}>
                {str(obj(m.description).identifier) || "模型 " + (i + 1)}
              </option>
            ))}
          </select>
        )}
        <button type="button" className="action ghost-outline ml-auto" onClick={addBone}>
          <Plus size={15} />
          骨骼
        </button>
        <button
          type="button"
          className="action ghost-outline"
          disabled={!bone}
          onClick={() => addCube()}
        >
          <Plus size={15} />
          方块
        </button>
      </div>
      <div className="grid min-h-0 flex-1 gap-3 overflow-y-auto p-3 md:grid-cols-[11rem_minmax(0,1fr)_16rem] md:grid-rows-[minmax(0,1fr)]">
        <div className="order-2 min-w-0 space-y-2 md:order-1 md:overflow-y-auto">
          <h3 className="text-sm font-semibold">模型层级</h3>
          <p className="text-xs leading-5 text-zinc-400">
            骨骼管理一组方块。选骨骼转动整个部位，选方块修改形状。
          </p>
          <div>{tree()}</div>
          {!bone && (
            <button type="button" className="action primary" onClick={addBone}>
              创建第一个骨骼
            </button>
          )}
        </div>
        <div className="order-1 grid min-w-0 grid-rows-[minmax(20rem,1fr)_auto] gap-2 md:order-2 md:overflow-y-auto">
          <Suspense fallback={<p className="p-3 text-sm">正在加载三维视图…</p>}>
            <Viewport
              model={model}
              selection={s}
              select={select}
              change={(next) => commit({ ...model, geo: next })}
              reset={reset}
            />
          </Suspense>
          <div className="space-y-2 rounded-lg border border-ink/10 p-2">
            <div className="flex items-center gap-2">
              <img
                className="alpha-board size-10 rounded object-contain [image-rendering:pixelated]"
                src={"data:image/png;base64," + texture}
                alt="实体贴图"
              />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold">
                  {texture === files.png
                    ? "已绑定贴图"
                    : texture === start.step.model.texture && !files.png
                      ? "示例贴图 · 可换成自己的 PNG"
                      : "当前贴图"}{" "}
                  · {width} × {height}
                </p>
                <p className="text-xs text-zinc-400">导入模型后，请选择配套的 PNG。</p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <PngInput
                label="上传贴图"
                onLoad={(image) => commit({ ...model, texture: image, texturePath: undefined })}
              />
              <select
                aria-label="使用项目贴图"
                className="control"
                value=""
                onChange={(e) => {
                  const f = files.snapshot.files[e.target.value];
                  if (f?.kind === "binary")
                    commit({ ...model, texture: f.base64, texturePath: e.target.value });
                }}
              >
                <option value="" disabled>
                  项目贴图
                </option>
                {textures.map((p) => (
                  <option key={p} value={p}>
                    {p.slice(12)}
                  </option>
                ))}
              </select>
            </div>
            <details>
              <summary className="cursor-pointer text-xs text-zinc-400">调整 UV 画布尺寸</summary>
              <Coordinates
                label="模型定义中的贴图大小"
                labels={["宽", "高"]}
                min={1}
                step={1}
                value={[width, height] as V2}
                change={(v) =>
                  commit({
                    ...model,
                    geo: {
                      ...geo,
                      description: {
                        ...description,
                        texture_width: Math.round(v[0]),
                        texture_height: Math.round(v[1]),
                      },
                    },
                  })
                }
              />
            </details>
          </div>
        </div>
        <div className="order-3 min-w-0 space-y-3 md:overflow-y-auto md:pr-1">
          {bone && (
            <>
              <div className="flex items-center gap-1">
                <h3 className="mr-auto truncate text-sm font-semibold">
                  {labels[bone.name] ?? bone.name} · {cube ? "方块 " + (s.cube! + 1) : "骨骼"}
                </h3>
                {cube && <IconButton icon={Copy} label="复制方块" onClick={() => addCube(true)} />}
                <IconButton
                  icon={Trash2}
                  danger
                  label={cube ? "删除方块" : "删除骨骼"}
                  onClick={remove}
                />
              </div>
              {cube ? (
                <>
                  <Coordinates
                    label="位置 · 起点"
                    value={cube.origin}
                    change={(v) => editCube({ origin: v })}
                  />
                  <Coordinates
                    label="尺寸 · 宽、高、深"
                    min={0}
                    value={cube.size}
                    change={(v) => editCube({ size: v })}
                  />
                </>
              ) : (
                <>
                  <label className="grid gap-1 text-xs">
                    骨骼名称
                    <input
                      className="control w-full"
                      value={rename ?? bone.name}
                      onChange={(e) =>
                        setRename(e.target.value === bone.name ? undefined : e.target.value)
                      }
                    />
                  </label>
                  {rename !== undefined && (
                    <button
                      type="button"
                      className="action ghost-outline w-full"
                      onClick={renameBone}
                    >
                      应用名称
                    </button>
                  )}
                  <label className="grid gap-1 text-xs">
                    跟随哪个骨骼
                    <select
                      className="control"
                      value={bone.parent ?? ""}
                      onChange={(e) => editBone({ parent: e.target.value || undefined })}
                    >
                      <option value="">独立骨骼</option>
                      {bones.filter(validParent).map((b) => (
                        <option key={b.name} value={b.name}>
                          {labels[b.name] ?? b.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    type="button"
                    className="action w-full ghost-outline"
                    onClick={() => addCube()}
                  >
                    给这个骨骼添加方块
                  </button>
                </>
              )}
              <Coordinates
                label="旋转角度（度）"
                value={(cube ?? bone).rotation ?? zero}
                step={5}
                change={(rotation) =>
                  cube
                    ? editCube({ rotation, pivot: cube.pivot ?? center(cube) })
                    : editBone({ rotation })
                }
              />
              <Coordinates
                label="轴心 · 围绕这个点转动"
                value={(cube ?? bone).pivot ?? (cube ? center(cube) : zero)}
                change={(pivot) => (cube ? editCube({ pivot }) : editBone({ pivot }))}
              />
              <label className="grid gap-1 text-xs">
                膨胀量 · inflate
                <input
                  type="number"
                  className="control"
                  step="any"
                  placeholder={cube ? "继承骨骼 " + (bone.inflate ?? 0) : "默认 0"}
                  value={(cube ?? bone).inflate ?? ""}
                  onChange={(e) => {
                    const inflate = e.target.value === "" ? undefined : e.target.valueAsNumber;
                    if (cube) editCube({ inflate });
                    else editBone({ inflate });
                  }}
                />
              </label>
              <label className="grid gap-1 text-xs">
                镜像 UV · mirror
                <select
                  className="control"
                  value={String((cube ?? bone).mirror ?? "")}
                  onChange={(e) => {
                    const mirror = e.target.value === "" ? undefined : e.target.value === "true";
                    if (cube) editCube({ mirror });
                    else editBone({ mirror });
                  }}
                >
                  <option value="">
                    {cube ? "继承骨骼（" + (bone.mirror ? "开" : "关") + "）" : "默认关闭"}
                  </option>
                  <option value="true">开启</option>
                  <option value="false">关闭</option>
                </select>
              </label>
              {cube && (
                <ModelUV
                  key={s.bone + "-" + s.cube}
                  cube={cube}
                  width={width}
                  height={height}
                  texture={texture}
                  change={editCube}
                />
              )}
            </>
          )}
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-ink/10 p-3">
        <p
          className={
            "mr-auto min-w-40 flex-1 text-xs " + (error ? "text-red-300" : "text-zinc-400")
          }
          role="status"
        >
          {error ||
            (!supported
              ? start.error
              : rename !== undefined
                ? "请先点击「应用名称」，或改回原名后再保存。"
                : !hasCubes
                  ? "先添加一个方块。"
                  : files.shared
                    ? "当前模型由多个实体共用，保存将为本实体创建副本。"
                    : files.client
                      ? "更新默认外观，已有渲染控制器将保留。"
                      : "保存时会自动绑定模型和贴图。")}
        </p>
        <button type="button" className="action" onClick={cancel}>
          取消
        </button>
        <button
          type="button"
          className="action primary"
          disabled={!hasCubes || !supported || rename !== undefined}
          onClick={save}
        >
          保存并绑定
        </button>
      </div>
    </Panel>
  );
}
