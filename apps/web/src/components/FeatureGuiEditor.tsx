import { projectFormatVersion, SHORT_NAME_REGEX, VirtualFileSystem, type VfsSnapshot } from "@mc-studio/bedrock";
import { ArrowRight, Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { useProjectStore } from "../store/projectStore.js";
import type { Navigate } from "../workspace.js";
import { Field } from "./DefinitionForm.js";
import { FeatureFields, TextInput } from "./FeatureFields.js";
import { FeatureOptions, RemoveOption } from "./FeatureOptions.js";
import { featureDocs, featureList } from "./featureCatalog.js";
import { Distribution, RuleConditions } from "./FeatureRuleFields.js";
import { Panel } from "./Panel.js";
import { type Row, obj, str, readJson } from "./blockLoot.js";
import {
  type FeatureKind,
  type Template,
  featureFiles,
  featureInfo,
  needsFeature,
  newFeature,
  templates,
} from "./feature.js";

function structureIds(snapshot: VfsSnapshot) {
  return Object.keys(snapshot.files)
    .filter((path) => /^BP\/structures\/.+\.mcstructure$/i.test(path))
    .map((path) => {
      const name = path.slice("BP/structures/".length).replace(/\.mcstructure$/i, "");
      return name.includes("/") ? name.replace("/", ":") : "mystructure:" + name;
    });
}

function Suggestions({ id, values }: { id: string; values: string[] }) {
  return (
    <datalist id={id}>
      {Array.from(new Set(values), (v) => v && <option key={v} value={v} />)}
    </datalist>
  );
}

export function CreateFeature({
  kind,
  target,
  onClose,
  onCreated,
}: {
  kind: FeatureKind;
  target?: string;
  onClose: () => void;
  onCreated: (path: string) => void;
}) {
  const snapshot = useProjectStore((s) => s.snapshot);
  const namespace = useProjectStore((s) => s.namespace);
  const applySnapshot = useProjectStore((s) => s.applySnapshot);
  const files = useMemo(() => featureFiles(snapshot), [snapshot]);
  const features = files.filter((file) => file.kind === "features" && file.identifier);
  const rule = kind === "feature_rules";
  const [template, setTemplate] = useState<Template>("single_block");
  const [input, setInput] = useState(target ? target.split(":").pop() + "_rule" : "");
  const [child, setChild] = useState(target ?? "");
  const [structure, setStructure] = useState("");
  const [block, setBlock] = useState("");
  const [query, setQuery] = useState("");
  const visible = (Object.keys(templates) as Template[]).filter((key) =>
    ("minecraft:" + key + "_feature " + templates[key].join(" ")).includes(
      query.trim().toLowerCase(),
    ),
  );
  const [preset, setPreset] = useState<boolean>();
  const name = input.trim();
  const id = namespace + ":" + name;
  const path = "BP/" + kind + "/" + name + ".json";
  const isStructure = !rule && template === "structure_template";
  const isBlock = !rule && template === "multi_block";
  const linked = rule || needsFeature(template);
  const ref = (isStructure ? structure : isBlock ? block : child).trim();
  const targetType = features.find((f) => f.identifier === ref)?.type;
  const underground =
    preset ?? ["ore", "geode", "fossil", "surface_relative_threshold"].includes(targetType || "");
  const error = !SHORT_NAME_REGEX.test(name)
    ? "名称以小写字母开头，可包含数字和下划线，最多 64 个字符。"
    : files.some((f) => f.path.toLowerCase() === path || (f.kind === kind && f.identifier === id))
      ? "文件名或标识符已被占用。"
      : (linked || isStructure || isBlock) && (!ref || /\s/.test(ref))
        ? "请选择或输入引用的 ID。"
        : !rule && linked && ref === id
          ? "地物不能直接引用自身。"
          : "";
  return (
    <Panel layout="picker" title={rule ? "新建地物生成规则" : "新建地物"} onClose={onClose}>
      <form
        className="space-y-4 p-4 sm:p-6"
        onSubmit={(event) => {
          event.preventDefault();
          if (error) return;
          const vfs = VirtualFileSystem.fromSnapshot(snapshot);
          vfs.writeJson(
            path,
            newFeature(id, rule ? "rule" : template, ref, underground, projectFormatVersion(snapshot), targetType),
          );
          applySnapshot(vfs.toSnapshot());
          onCreated(path);
        }}
      >
        {!rule && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2 text-sm">
              <strong>地物类型 · {templates[template][0]}</strong>
              <a
                href={featureList}
                target="_blank"
                rel="noreferrer"
                className="text-xs text-emerald-300"
              >
                微软地物列表 ↗
              </a>
            </div>
            <input
              className="control w-full"
              type="search"
              placeholder="搜索中文名称或 minecraft: 类型 ID"
              aria-label="搜索地物类型"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <div className="grid max-h-[36vh] grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-3">
              {!visible.length && (
                <span className="text-sm text-zinc-400">没有匹配的地物类型。</span>
              )}
              {visible.map((key) => (
                <button
                  type="button"
                  key={key}
                  aria-pressed={template === key}
                  onClick={() => setTemplate(key)}
                  className={
                    "rounded-xl border p-3 text-left " +
                    (template === key
                      ? "border-emerald-400/60 bg-emerald-400/10"
                      : "border-ink/10 hover:border-ink/25")
                  }
                >
                  <strong className="font-medium">{templates[key][0]}</strong>
                  <code className="block break-all text-xs text-zinc-400">{key}_feature</code>
                  <span className="mt-1 block text-xs text-zinc-400">{templates[key][1]}</span>
                </button>
              ))}
            </div>
          </div>
        )}
        <Field label={(rule ? "规则名称" : "地物名称") + " · " + namespace + ":"}>
          <input
            className="control"
            required
            autoCapitalize="off"
            spellCheck={false}
            value={input}
            placeholder={rule ? "forest_oak_rule" : "forest_oak"}
            onChange={(e) => setInput(e.target.value)}
          />
        </Field>
        {(linked || isStructure) && (
          <Field label={isStructure ? "结构 ID" : rule ? "目标地物 ID" : "子地物 ID"}>
            <input
              className="control min-w-0"
              required
              autoCapitalize="off"
              spellCheck={false}
              list="create-targets"
              placeholder="从项目中选择或输入完整 ID"
              value={isStructure ? structure : child}
              onChange={(e) =>
                isStructure ? setStructure(e.target.value) : setChild(e.target.value)
              }
            />
            <Suggestions
              id="create-targets"
              values={isStructure ? structureIds(snapshot) : features.map((f) => f.identifier)}
            />
          </Field>
        )}
        {isBlock && (
          <Field label="多格方块 ID · 必须使用第 0 段">
            <input
              className="control"
              required
              spellCheck={false}
              list="multi-blocks"
              value={block}
              placeholder="选择多格方块或输入外部方块 ID"
              onChange={(e) => setBlock(e.target.value)}
            />
            <Suggestions
              id="multi-blocks"
              values={Object.keys(snapshot.files)
                .filter((p) => /^BP\/blocks\/.+\.json$/i.test(p))
                .map((p) => {
                  const description = obj(
                    obj(readJson(snapshot, p)?.["minecraft:block"]).description,
                  );
                  return "minecraft:multi_block" in obj(description.traits)
                    ? str(description.identifier)
                    : "";
                })}
            />
          </Field>
        )}
        {rule && targetType?.endsWith("cave_carver") && (
          <p className="text-sm text-zinc-300">
            洞穴雕刻使用预生成阶段 · pregeneration_pass，
            {targetType === "nether_cave_carver" ? "下界" : "主世界"}。
          </p>
        )}
        {rule && !targetType?.endsWith("cave_carver") && (
          <Field label="初始分布 · 主世界">
            <select
              className="control"
              value={underground ? "ore" : "surface"}
              onChange={(e) => setPreset(e.target.value === "ore")}
            >
              <option value="surface">地表 · 按地形高度放置 1 次</option>
              <option value="ore">地下 · Y 为 0 到 64，尝试 6 次</option>
            </select>
          </Field>
        )}
        <p className="break-all text-xs text-zinc-400">{error || id + " · " + path}</p>
        <div className="flex justify-end gap-2">
          <button className="action" type="button" onClick={onClose}>
            取消
          </button>
          <button className="action primary" type="submit" disabled={!!error}>
            创建并编辑
          </button>
        </div>
      </form>
    </Panel>
  );
}

export function FeatureGuiEditor({
  kind,
  doc,
  path,
  save,
  navigate,
}: {
  kind: FeatureKind;
  doc: Row;
  path: string;
  save: (next: Row) => void;
  navigate: Navigate;
}) {
  const snapshot = useProjectStore((s) => s.snapshot);
  const references = useProjectStore((s) => s.references);
  const selectFile = useProjectStore((s) => s.selectFile);
  const [creating, setCreating] = useState(false);
  const rule = kind === "feature_rules";
  const { root, identifier, type, description, body, targets } = featureInfo(doc, kind);
  const files = useMemo(() => featureFiles(snapshot), [snapshot]);
  const features = files.filter((f) => f.kind === "features" && f.path !== path);
  const incoming = rule ? [] : files.filter((f) => f.targets.includes(identifier));
  const carver =
    rule &&
    features.some(
      (f) => f.identifier === description.places_feature && f.type.endsWith("cave_carver"),
    );
  const template = Object.hasOwn(templates, type) ? templates[type as Template] : undefined;
  function open(file: string, destination: FeatureKind) {
    selectFile(file);
    navigate(destination, "edit");
  }
  function update(patch: Row) {
    save({ ...doc, [root]: { ...body, ...patch } });
  }
  const legacyScatter =
    type === "scatter" && body.distribution === undefined && "iterations" in body;
  const { description: _, ...params } = body;
  const retained: Row = { description };
  if (type === "scatter") {
    if ("distribution" in body) retained.distribution = body.distribution;
    delete params.distribution;
    if (legacyScatter)
      for (const k of ["iterations", "scatter_chance", "coordinate_eval_order", "x", "y", "z"]) {
        retained[k] = body[k];
        delete params[k];
      }
  }
  return (
    <div className="page editor-grid">
      <Suggestions id="feature-ids" values={features.map((f) => f.identifier)} />
      <Suggestions id="structure-ids" values={structureIds(snapshot)} />
      <Suggestions
        id="feature-blocks"
        values={Array.from(references.nodes.values())
          .filter((n) => n.kind === "block" && n.path)
          .map((n) => n.id)}
      />
      <div className="editor-aux min-w-0 space-y-3">
        <section className="surface space-y-3">
          <h2 className="font-semibold">{rule ? "地物生成规则" : template?.[0] || "地物"}</h2>
          <code className="block break-all text-sm text-emerald-300">{identifier}</code>
          <p className="break-all text-xs text-zinc-400">
            {root} · {str(doc.format_version)}
          </p>
          {template && <p className="text-sm text-zinc-300">{template[1]}</p>}
          <a
            className="block text-xs text-emerald-300 hover:underline"
            target="_blank"
            rel="noreferrer"
            href={rule || template ? featureDocs(type) : featureList}
          >
            微软文档 ↗
          </a>
          {rule && (
            <TextInput
              label="目标地物 ID"
              list="feature-ids"
              value={str(description.places_feature)}
              change={(places_feature) =>
                update({ description: { ...description, places_feature } })
              }
            />
          )}
        </section>
        {targets.length > 0 && (
          <section className="surface space-y-2">
            <h2 className="font-semibold">{rule ? "关联地物" : "子地物"}</h2>
            {Array.from(new Set(targets), (id) => {
              const match = features.find((f) => f.identifier === id);
              return match ? (
                <button
                  key={id}
                  type="button"
                  className="action w-full text-emerald-300"
                  onClick={() => open(match.path, "features")}
                >
                  <span className="truncate">{id}</span>
                  <ArrowRight size={16} />
                </button>
              ) : (
                <p key={id} className="break-all text-sm text-amber-300">
                  {id} ·{" "}
                  {id === identifier && !rule ? "不能引用自身" : "项目内未找到，请确认外部引用"}
                </p>
              );
            })}
          </section>
        )}
        {!rule && (
          <section className="surface space-y-3">
            <h2 className="font-semibold">引用此地物</h2>
            {incoming.map((f) => (
              <button
                key={f.path}
                type="button"
                className="action w-full"
                onClick={() => open(f.path, f.kind)}
              >
                <span className="truncate">
                  {f.kind === "features" ? "地物" : "规则"} · {f.identifier}
                </span>
                <ArrowRight size={16} />
              </button>
            ))}
            <button
              className="action ghost-outline"
              type="button"
              onClick={() => setCreating(true)}
            >
              <Plus size={16} />
              新建生成规则
            </button>
          </section>
        )}
      </div>
      <div className="min-w-0 space-y-4">
        {rule ? (
          <>
            {carver && obj(body.conditions).placement_pass !== "pregeneration_pass" && (
              <p className="text-sm text-amber-300">
                洞穴雕刻仅在预生成阶段生效，请将生成阶段改为预生成。
              </p>
            )}
            <RuleConditions
              value={obj(body.conditions)}
              change={(conditions) => update({ conditions })}
            />
          </>
        ) : (
          <section className="surface space-y-4">
            <h2 className="font-semibold">地物组件</h2>
            <FeatureFields
              value={params}
              type={type}
              change={(next) => save({ ...doc, [root]: { ...retained, ...next } })}
            />
          </section>
        )}
        {rule && (
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-semibold">规则组件</h2>
            {body.distribution === undefined ? (
              <FeatureOptions type="feature_rules" value={body} change={update} />
            ) : (
              <div className="flex items-center gap-1 text-xs text-zinc-400">
                distribution
                <RemoveOption
                  type="feature_rules"
                  name="distribution"
                  value={body}
                  change={(next) => save({ ...doc, [root]: next })}
                />
              </div>
            )}
          </div>
        )}
        {((rule && body.distribution !== undefined) || type === "scatter") && (
          <Distribution
            value={legacyScatter ? body : body.distribution}
            change={(next) =>
              legacyScatter ? save({ ...doc, [root]: next }) : update({ distribution: next })
            }
          />
        )}
      </div>
      {creating && (
        <CreateFeature
          kind="feature_rules"
          target={identifier}
          onClose={() => setCreating(false)}
          onCreated={(file) => open(file, "feature_rules")}
        />
      )}
    </div>
  );
}
