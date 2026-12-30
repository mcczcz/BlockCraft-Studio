import { IDENTIFIER_REGEX, projectFormatVersion, SHORT_NAME_REGEX, VirtualFileSystem } from "@mc-studio/bedrock";
import { ArrowRight, Plus, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { useProjectStore } from "../store/projectStore.js";
import type { Navigate } from "../workspace.js";
import { Field, NumberField } from "./DefinitionForm.js";
import { BehaviorOrder } from "./BehaviorOrder.js";
import { EntityStudio } from "./EntityStudio.js";
import { createMob, presets, type Preset } from "./entityPresets.js";
import { EntityBehavior } from "./EntityBehavior.js";
import { AddName, without } from "./DefinitionControls.js";
import { EntityFields } from "./EntityFields.js";
import { EntityAppearance } from "./EntityModelEditor.js";
import { Panel } from "./Panel.js";
import { DefinitionTemplates } from "./VanillaPicker.js";
import { type Row, isRow, obj, str } from "./blockLoot.js";
import { type EntityKind, entityFiles, entityInfo, newCondition, newEntityFile } from "./entity.js";

function EntityIdField({ value, change }: { value: string; change: (id: string) => void }) {
  const snapshot = useProjectStore((s) => s.snapshot);
  const ids = useMemo(() => new Set(entityFiles(snapshot, "entities").map((e) => e.identifier)), [snapshot]);
  return (
    <Field label="目标实体 ID">
      <input
        className="control min-w-0"
        required
        autoCapitalize="off"
        spellCheck={false}
        placeholder="选择项目实体或输入命名空间:名称"
        list="spawn-entity-ids"
        value={value}
        onChange={(e) => change(e.target.value)}
      />
      <datalist id="spawn-entity-ids">
        {Array.from(ids, (id) => id && <option key={id} value={id} />)}
      </datalist>
    </Field>
  );
}

export function CreateEntity({ kind, target, onClose, onCreated }: {
  kind: EntityKind;
  target?: string;
  onClose: () => void;
  onCreated: (path: string, mode?: "gui" | "code") => void;
}) {
  const snapshot = useProjectStore((s) => s.snapshot);
  const namespace = useProjectStore((s) => s.namespace);
  const applySnapshot = useProjectStore((s) => s.applySnapshot);
  const entity = kind === "entities";
  const [input, setInput] = useState(target ?? "");
  const [filename, setFilename] = useState<string>();
  const [preset, setPreset] = useState<Preset>("blank");
  const [hp, setHp] = useState(20);
  const [speed, setSpeed] = useState(0.25);
  const [damage, setDamage] = useState(0);
  const [appearance, setAppearance] = useState(false);
  const [failure, setFailure] = useState("");
  const name = input.trim();
  const id = entity ? `${namespace}:${name}` : name;
  const file = (filename ?? id.split(":")[1] ?? "").trim();
  const path = `BP/${kind}/${file}.json`;
  const files = useMemo(() => entityFiles(snapshot, kind), [snapshot, kind]);
  const valid = entity ? SHORT_NAME_REGEX.test(name) : IDENTIFIER_REGEX.test(id) || (target === id && !!id);
  const error = !valid
    ? entity ? "名称须以小写字母开头，限 64 位小写字母、数字或下划线。" : "请填写完整 ID，例如 minecraft:cow。"
    : files.some((entry) => entry.identifier === id)
      ? entity ? "该实体 ID 已存在。" : "该实体已有生成规则，请在原文件中添加条件组。"
      : !/^[a-z0-9_-]+(\/[a-z0-9_-]+)*$/.test(file)
        ? "文件名可使用小写字母、数字、下划线、短横线和 /。"
        : files.some((entry) => entry.path.toLowerCase() === path) ? "文件已存在，请更换文件名。" : "";
  return (
    <Panel layout="picker" title={entity ? "新建实体" : "新建实体生成规则"} onClose={onClose}>
      {!target && <div className="px-5 pt-4"><DefinitionTemplates kind={kind} onOpen={onCreated} /></div>}
      <form className="space-y-4 p-5" onSubmit={(e) => {
        e.preventDefault();
        if (error) return;
        try {
          if (entity) {
            applySnapshot(createMob(snapshot, id, path, preset, hp, speed, damage, appearance), path);
          } else {
            const vfs = VirtualFileSystem.fromSnapshot(snapshot);
            vfs.writeJson(path, newEntityFile(kind, id, projectFormatVersion(snapshot)));
            applySnapshot(vfs.toSnapshot());
          }
        } catch (err) {
          setFailure((err as Error).message);
          return;
        }
        onCreated(path);
      }}>
        {entity && <>
          <h3 className="font-semibold">选择行为模板</h3>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {(Object.keys(presets) as Preset[]).map((key) => (
              <button type="button" key={key} className="action ghost-outline justify-start"
                aria-pressed={key === preset} onClick={() => {
                  setPreset(key);
                  setFailure("");
                  const [, , health, movement, attack] = presets[key];
                  setHp(health); setSpeed(movement); setDamage(attack);
                }}>{presets[key][0]}</button>
            ))}
          </div>
          <p className="text-sm text-emerald-300">{presets[preset][1]}</p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <NumberField label="生命值" min={1} value={hp} onChange={setHp} />
            <NumberField label="移动速度" step="any" value={speed} onChange={setSpeed} />
            {(preset === "hostile" || preset === "boss") &&
              <NumberField label="攻击伤害" min={1} value={damage} onChange={setDamage} />}
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={appearance} onChange={(e) => setAppearance(e.target.checked)} />
            同时创建四足示例模型、贴图、渲染控制器及待机和移动动画
          </label>
        </>}
        {entity ? (
          <Field label={`实体名称 · ${namespace}:`}>
            <input className="control" required placeholder="forest_deer" value={input}
              autoCapitalize="off" spellCheck={false} onChange={(e) => setInput(e.target.value)} />
          </Field>
        ) : <EntityIdField value={input} change={setInput} />}
        <Field label="文件名（不含 .json）">
          <input className="control" required value={filename ?? file} placeholder="forest_deer"
            autoCapitalize="off" spellCheck={false} onChange={(e) => setFilename(e.target.value)} />
        </Field>
        <p className="text-sm text-zinc-400">
          {entity
            ? "创建后可在「外观与模型」中制作或导入模型，绑定贴图。"
            : "默认在主世界地表、亮度 7–15 时生成，每群 1–3 只。创建后可调整。"}
        </p>
        <p className="break-all text-xs text-zinc-400">{error || `${id} · ${path}`}</p>
        {failure && <p role="alert" className="text-sm text-amber-300">{failure}</p>}
        <div className="flex justify-end gap-2">
          <button className="action" type="button" onClick={onClose}>取消</button>
          <button className="action primary" type="submit" disabled={!!error}>创建并编辑</button>
        </div>
      </form>
    </Panel>
  );
}

const populations = {
  animal: "动物", monster: "怪物", water_animal: "水生动物", ambient: "环境生物",
  cat: "猫", pillager: "掠夺者",
};

function SpawnDescription({ description, path, change }: {
  description: Row;
  path: string;
  change: (patch: Row) => void;
}) {
  const snapshot = useProjectStore((s) => s.snapshot);
  const id = str(description.identifier);
  const [input, setInput] = useState(id);
  const population = str(description.population_control);
  const target = input.trim();
  const rules = useMemo(() => entityFiles(snapshot, "spawn_rules"), [snapshot]);
  const duplicate = rules.some((e) => e.path !== path && e.identifier === target);
  return (
    <>
      <EntityIdField value={input} change={setInput} />
      {input !== id && (
        <div className="space-y-2 text-xs">
          {duplicate && <p className="text-amber-300">此实体已有生成规则。</p>}
          {!IDENTIFIER_REGEX.test(target) && <p className="text-amber-300">请输入命名空间:名称。</p>}
          <button className="action primary" type="button" disabled={duplicate || !IDENTIFIER_REGEX.test(target)}
            onClick={() => {
              setInput(target);
              change({ identifier: target });
            }}>更换目标</button>
          <button className="action" type="button" onClick={() => setInput(id)}>取消</button>
        </div>
      )}
      <Field label="种群控制">
        <select className="control" value={population} onChange={(e) => change({ population_control: e.target.value })}>
          {!Object.hasOwn(populations, population) && <option value={population} disabled>{population || "未指定"}</option>}
          {Object.entries(populations).map(([key, label]) => <option key={key} value={key}>{label} · {key}</option>)}
        </select>
      </Field>
    </>
  );
}

export function EntityGuiEditor({ kind, doc, path, save, navigate }: {
  kind: EntityKind;
  doc: Row;
  path: string;
  save: (next: Row) => void;
  navigate: Navigate;
}) {
  const snapshot = useProjectStore((s) => s.snapshot);
  const selectFile = useProjectStore((s) => s.selectFile);
  const [creating, setCreating] = useState(false);
  const [group, setGroup] = useState("");
  const entity = kind === "entities";
  const other = entity ? "spawn_rules" : "entities";
  const { root, body, description, identifier, components, conditions } = entityInfo(doc, kind);
  const links = entityFiles(snapshot, other).filter((e) => e.identifier === identifier);
  const groups = obj(body.component_groups);
  const current = group && isRow(groups[group]) ? group : "";
  const scope = current ? obj(groups[current]) : components;
  const changeScope = (next: Row) =>
    update(current ? { component_groups: { ...groups, [current]: next } } : { components: next });
  const update = (patch: Row) => save({ ...doc, [root]: { ...body, ...patch } });
  const change = (patch: Row) => update({ description: { ...description, ...patch } });
  const code = () => navigate(kind, "code");
  function open(file: string) {
    selectFile(file);
    navigate(other, "edit");
  }
  return (
    <div className="page editor-grid">
      <div className="editor-aux min-w-0 space-y-3">
        <section className="surface space-y-4">
          <h2 className="font-semibold">基本信息</h2>
          <p className="text-xs text-zinc-400">格式版本 {str(doc.format_version) || "未指定"}</p>
          {entity ? (
            <>
              <code className="block break-all text-sm text-emerald-300">{identifier}</code>
              {Object.entries({ is_spawnable: "提供刷怪蛋", is_summonable: "允许 /summon 召唤", is_experimental: "实验性实体" }).map(([key, label]) => (
                <label key={key} data-field={label} data-keywords={key} className="flex items-center gap-2 text-sm text-zinc-300">
                  <input type="checkbox" className="accent-emerald-500" checked={description[key] === true}
                    onChange={(e) => change({ [key]: e.target.checked })} />{label}
                </label>
              ))}
            </>
          ) : <SpawnDescription key={identifier} description={description} path={path} change={change} />}
        </section>
        {entity && <EntityStudio key={path} path={path} body={body} />}
        {entity && <EntityAppearance key={identifier} identifier={identifier} />}
        <section className="surface space-y-3">
          <h2 className="font-semibold">{entity ? "实体生成规则" : "关联实体"}</h2>
          {links.map(({ path: file }) => (
            <button key={file} type="button" className="action w-full text-emerald-300" onClick={() => open(file)}>
              <span className="truncate" title={file}>{file}</span><ArrowRight size={16} />
            </button>
          ))}
          {!links.length && (entity ? (
            <button type="button" className="action ghost-outline" onClick={() => setCreating(true)}>
              <Plus size={16} />新建生成规则
            </button>
          ) : <p className="text-sm text-zinc-400">项目中未找到同 ID 实体。原版实体无需在项目内定义。</p>)}
        </section>
      </div>
      {entity ? (
        <div className="min-w-0 space-y-4">
          <section className="surface min-w-0 space-y-4">
            <h2 className="font-semibold">实体组件</h2>
            {Object.keys(groups).length > 0 && (
              <div className="space-y-1">
                <p className="text-xs text-zinc-400">基础组件始终生效，组件组可通过事件启用。</p>
                <div className="flex flex-wrap gap-1" role="group" aria-label="编辑范围">
                  {["", ...Object.keys(groups)].map((id) => (
                    <button key={id} type="button" className="action max-w-full text-[13px]"
                      data-outline={id ? `组件组 · ${id}` : "基础组件"} data-activate
                      data-keywords={Object.keys(id ? obj(groups[id]) : components).join(" ")}
                      aria-pressed={id === current} disabled={!!id && !isRow(groups[id])}
                      onClick={() => setGroup(id)}>
                      <span className="truncate">{id || "基础组件"}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            <AddName
              label="添加组件组"
              entries={groups}
              placeholder={identifier.split(":")[0] + ":adult"}
              add={(id) => {
                update({ component_groups: { ...groups, [id]: {} } });
                setGroup(id);
              }}
            />
            {current && (
              <button type="button" className="action danger" onClick={() => {
                if (!window.confirm("删除组件组 " + current + " 及组内组件？事件中的引用将保留，请按需修改。")) return;
                update({ component_groups: without(groups, current) });
                setGroup("");
              }}>删除当前组件组</button>
            )}
            <BehaviorOrder key={"order:" + current} body={body} value={scope} change={changeScope} />
            <EntityFields key={current} kind={kind} value={scope} code={code} change={changeScope} />
          </section>
          <EntityBehavior body={body} update={update} />
        </div>
      ) : (
        <div className="min-w-0 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">生成条件 · {conditions.length} 组</h2>
            <button type="button" className="action primary" onClick={() => update({ conditions: [...conditions, newCondition()] })}>
              <Plus size={16} />添加条件组
            </button>
          </div>
          <p className="text-sm text-zinc-400">同一组内的限制同时生效。不同条件组可分别设置生成环境、权重和数量。</p>
          {conditions.map((condition, index) => (
            <section key={index} className="surface space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold">条件组 {index + 1}</h3>
                <button type="button" className="action danger" aria-label={`删除条件组 ${index + 1}`}
                  disabled={conditions.length === 1} title={conditions.length === 1 ? "至少保留一组" : "删除条件组"}
                  onClick={() => {
                    if (window.confirm(`确定删除条件组 ${index + 1} 及其中的所有配置？`))
                      update({ conditions: conditions.filter((_, i) => i !== index) });
                  }}><Trash2 size={16} /></button>
              </div>
              <EntityFields kind={kind} value={condition} code={code}
                change={(next) => update({ conditions: conditions.map((c, i) => i === index ? next : c) })} />
            </section>
          ))}
        </div>
      )}
      {creating && <CreateEntity kind="spawn_rules" target={identifier} onClose={() => setCreating(false)} onCreated={open} />}
    </div>
  );
}
