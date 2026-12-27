import { ArrowUpRight, Plus } from "lucide-react";
import { useState } from "react";
import { useProjectStore } from "../store/projectStore.js";
import type { Navigate } from "../workspace.js";
import { BlockTexture } from "./BlockTexture.js";
import { BlockVariants } from "./BlockVariants.js";
import { ComponentCard, digest } from "./ComponentCard.js";
import { ComponentOptions, JsonField } from "./ComponentOptions.js";
import { CreateDefinition, Field, NumberField } from "./DefinitionForm.js";
import { LootSummary } from "./LootSummary.js";
import { Panel } from "./Panel.js";
import { blockCatalog } from "./blockCatalog.js";
import {
  type Row,
  blockInfo,
  isRow,
  obj,
  str,
  tablePaths,
  translation,
  withComponents,
} from "./blockLoot.js";
import { fieldLabels } from "./lootModel.js";

const categories: Record<string, string> = {
  construction: "建筑",
  nature: "自然",
  items: "物品",
  equipment: "装备",
  none: "隐藏",
};
const catalog: Record<
  string,
  {
    label: string;
    initial: unknown;
    max?: number;
    decimal?: boolean;
    field?: string;
    unit?: string;
  }
> = {
  "minecraft:destructible_by_mining": {
    label: "挖掘破坏",
    initial: { seconds_to_destroy: 1.5 },
    field: "seconds_to_destroy",
    unit: "破坏时间（秒）",
    decimal: true,
  },
  "minecraft:destructible_by_explosion": {
    label: "爆炸破坏",
    initial: { explosion_resistance: 6 },
    field: "explosion_resistance",
    unit: "爆炸抗性",
    decimal: true,
  },
  "minecraft:light_emission": { label: "发光强度", initial: 15, max: 15 },
  "minecraft:light_dampening": { label: "光照衰减", initial: 0, max: 15 },
  "minecraft:friction": { label: "摩擦系数", initial: 0.4, max: 0.9, decimal: true },
  "minecraft:map_color": { label: "地图颜色", initial: "#808080" },
  "minecraft:collision_box": { label: "碰撞箱", initial: true },
  "minecraft:selection_box": { label: "选择框", initial: true },
  "minecraft:flammable": {
    label: "可燃性",
    initial: { catch_chance_modifier: 5, destroy_chance_modifier: 20 },
  },
  "minecraft:replaceable": { label: "允许替换", initial: {} },
  ...blockCatalog,
};
const dedicated = new Set([
  "minecraft:geometry",
  "minecraft:material_instances",
  "minecraft:loot",
  "minecraft:display_name",
]);
// 折叠标题里的取值摘要用中文键名，避免直接暴露 seconds_to_destroy 这类原始字段名。
const valueLabels: Record<string, string> = {
  ...fieldLabels,
  catch_chance_modifier: "着火概率系数",
  destroy_chance_modifier: "烧毁概率系数",
};
for (const spec of Object.values(catalog))
  if (spec.field) valueLabels[spec.field] = spec.unit ?? spec.field;

function ComponentField({
  id,
  value,
  change,
  code,
}: { id: string; value: unknown; change: (v: unknown) => void; code: () => void }) {
  const spec = catalog[id];
  if (id === "minecraft:collision_box" || id === "minecraft:selection_box") {
    const collision = id === "minecraft:collision_box";
    const bounds = isRow(value) && ("min" in value || "max" in value);
    if ((typeof value !== "boolean" && !isRow(value)) || (isRow(value) && "shape" in value))
      return <JsonField label={spec!.label} value={value} change={change} />;
    const first = bounds ? "min" : "origin",
      second = bounds ? "max" : "size";
    const low = bounds ? [0, 0, 0] : [-8, 0, -8],
      high = bounds ? [16, 24, 16] : [8, 16, 8];
    const start = Array.isArray(obj(value)[first]) ? (obj(value)[first] as number[]) : low;
    const end = Array.isArray(obj(value)[second])
      ? (obj(value)[second] as number[])
      : bounds
        ? high
        : [16, 16, 16];
    return (
      <div className="space-y-2">
        <select
          aria-label={spec!.label}
          className="control w-full"
          value={isRow(value) ? first : String(value)}
          onChange={(e) =>
            change(
              e.target.value === "origin"
                ? { origin: [-8, 0, -8], size: [16, 16, 16] }
                : e.target.value === "min"
                  ? { min: [0, 0, 0], max: [16, 16, 16] }
                  : e.target.value === "true",
            )
          }
        >
          <option value="true">完整方块</option>
          <option value="false">关闭</option>
          <option value="origin">自定义 · origin / size</option>
          {collision && <option value="min">自定义 · min / max</option>}
        </select>
        {isRow(value) &&
          [first, second].map((key, k) => (
            <div className="grid grid-cols-3 gap-2" key={key}>
              {["X", "Y", "Z"].map((axis, i) => {
                const vector = k ? end : start;
                return (
                  <NumberField
                    key={axis}
                    label={key + " " + axis}
                    value={vector[i]!}
                    step="any"
                    min={k ? (bounds ? start[i] : 0) : low[i]}
                    max={k ? high[i]! - (bounds ? 0 : start[i]!) : high[i]}
                    onChange={(n) => {
                      const next = { ...value, [key]: vector.map((v, j) => (j === i ? n : v)) };
                      if (!k)
                        next[second] = end.map((v, j) =>
                          j === i ? (bounds ? Math.max(n, v) : Math.min(high[i]! - n, v)) : v,
                        );
                      change(next);
                    }}
                  />
                );
              })}
            </div>
          ))}
      </div>
    );
  }
  const definition = blockCatalog[id];
  if (definition && isRow(value))
    return <ComponentOptions id={id} spec={definition} value={value} change={change} block />;
  if (spec && typeof value === "number" && typeof spec.initial === "number")
    return (
      <NumberField
        label={spec.max ? "取值 0 – " + spec.max : "数值"}
        value={value}
        max={spec.max}
        step={spec.decimal ? "any" : 1}
        onChange={change}
      />
    );
  if (spec?.field && (typeof value === "boolean" || isRow(value))) {
    const field = spec.field;
    const current = obj(value)[field];
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="破坏方式">
          <select
            className="control"
            value={typeof value === "boolean" ? String(value) : "custom"}
            onChange={(e) =>
              change(e.target.value === "custom" ? spec.initial : e.target.value === "true")
            }
          >
            <option value="custom">自定义</option>
            <option value="true">允许</option>
            <option value="false">禁止</option>
          </select>
        </Field>
        {isRow(value) && (
          <NumberField
            label={spec.unit!}
            value={typeof current === "number" ? current : 0}
            step="any"
            onChange={(n) => change({ ...value, [field]: n })}
          />
        )}
      </div>
    );
  }
  if (id === "minecraft:flammable" && isRow(value))
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        {Object.entries({
          catch_chance_modifier: "着火概率系数",
          destroy_chance_modifier: "烧毁概率系数",
        }).map(([key, label]) => (
          <NumberField
            key={key}
            label={label}
            value={Number(value[key] ?? 0)}
            onChange={(n) => change({ ...value, [key]: n })}
          />
        ))}
      </div>
    );
  if (spec && typeof value === "boolean")
    return (
      <select
        className="control w-full"
        aria-label={spec.label}
        value={String(value)}
        onChange={(e) => change(e.target.value === "true")}
      >
        <option value="true">开启</option>
        <option value="false">关闭</option>
      </select>
    );
  if (id === "minecraft:map_color" && typeof value === "string")
    return (
      <div className="flex gap-2">
        <input
          aria-label="选择地图颜色"
          type="color"
          className="size-10"
          value={value}
          onChange={(e) => change(e.target.value)}
        />
        <input
          aria-label="地图颜色代码"
          className="control flex-1"
          value={value}
          onChange={(e) => change(e.target.value)}
        />
      </div>
    );
  if (id === "minecraft:replaceable") return <span className="chip">已启用</span>;
  return (
    <details className="text-sm text-zinc-400">
      <summary className="cursor-pointer">查看原始配置</summary>
      <pre className="my-2 overflow-auto rounded-lg bg-zinc-950 p-3 text-xs">
        {JSON.stringify(value, null, 2)}
      </pre>
      <button type="button" className="action text-emerald-300" onClick={code}>
        在 JSON 中编辑
      </button>
    </details>
  );
}

export function BlockGuiEditor({
  doc,
  path,
  save,
  navigate,
}: { doc: Row; path: string; save: (doc: Row) => void; navigate: Navigate }) {
  const snapshot = useProjectStore((s) => s.snapshot);
  const updateTextFile = useProjectStore((s) => s.updateTextFile);
  const selectFile = useProjectStore((s) => s.selectFile);
  const [panel, setPanel] = useState<"components" | "loot" | null>(null);
  const [search, setSearch] = useState("");
  const { body, description, identifier, components, key } = blockInfo(doc);
  const menu = obj(description.menu_category);
  const category = str(menu.category);
  const names = Object.keys(components).filter((id) => !dedicated.has(id));
  const tables = tablePaths(snapshot);
  const loot = str(components["minecraft:loot"]);
  const linked = tables.includes("BP/" + loot);
  const explicitName = str(components["minecraft:display_name"]);
  const localized =
    !explicitName ||
    explicitName.startsWith("tile.") ||
    ["zh_CN", "en_US"].some((locale) => translation(snapshot, locale, key).value);
  function setComponent(id: string, value: unknown) {
    save(withComponents(doc, { [id]: value }));
  }
  return (
    <div className="page editor-grid">
      <div className="editor-aux min-w-0 space-y-3">
        <section className="surface space-y-4">
          <h2 className="font-semibold">基本信息</h2>
          <div className="space-y-1 text-xs text-zinc-400">
            <code className="block break-all text-emerald-300">{identifier}</code>
            方块格式 {str(doc.format_version)}
          </div>
          {localized ? (
            [
              ["zh_CN", "中文显示名"],
              ["en_US", "英文显示名"],
            ].map(([locale, label]) => {
              const lang = translation(snapshot, locale!, key);
              return (
                <Field key={locale} label={label!}>
                  <input
                    className="control"
                    value={lang.value}
                    placeholder={identifier}
                    onChange={(e) => updateTextFile(lang.path, lang.set(e.target.value))}
                  />
                </Field>
              );
            })
          ) : (
            <Field label="显示名或翻译键">
              <input
                className="control"
                value={explicitName}
                onChange={(e) => setComponent("minecraft:display_name", e.target.value)}
              />
            </Field>
          )}
          <Field label="创造栏分类">
            <select
              className="control"
              value={category}
              onChange={(e) =>
                save({
                  ...doc,
                  "minecraft:block": {
                    ...body,
                    description: {
                      ...description,
                      menu_category: { ...menu, category: e.target.value },
                    },
                  },
                })
              }
            >
              {!categories[category] && (
                <option value={category} disabled>
                  {category || "未指定"}
                </option>
              )}
              {Object.entries(categories).map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </Field>
        </section>
        <BlockTexture path={path} doc={doc} save={save} />
      </div>
      <div className="min-w-0 space-y-4">
        <section className="surface space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">破坏掉落</h2>
            <button type="button" className="action ghost-outline" onClick={() => setPanel("loot")}>
              <Plus size={16} />
              新建并绑定
            </button>
          </div>
          <Field label="战利品表">
            <select
              className="control"
              value={loot}
              onChange={(e) => setComponent("minecraft:loot", e.target.value || undefined)}
            >
              <option value="">默认掉落（未绑定）</option>
              {loot && !linked && <option value={loot}>{loot} · 项目外</option>}
              {tables.map((file) => (
                <option key={file} value={file.slice(3)}>
                  {file.slice(3)}
                </option>
              ))}
            </select>
          </Field>
          {linked ? (
            <>
              <LootSummary path={"BP/" + loot} />
              <button
                type="button"
                className="action text-emerald-300"
                onClick={() => {
                  selectFile("BP/" + loot);
                  navigate("loot_tables", "edit");
                }}
              >
                编辑战利品表
                <ArrowUpRight size={15} />
              </button>
            </>
          ) : loot ? (
            <p className="text-xs text-amber-300">项目内找不到此表，请核对路径或外部依赖。</p>
          ) : (
            <p className="text-xs text-zinc-400">绑定空表可让方块被破坏时不掉落物品。</p>
          )}
        </section>
        <BlockVariants
          body={body}
          change={(patch) => save({ ...doc, "minecraft:block": { ...body, ...patch } })}
          catalog={catalog}
          field={(id, value, change) =>
            catalog[id] ? (
              <ComponentField
                id={id}
                value={value}
                change={change}
                code={() => navigate("blocks", "code")}
              />
            ) : typeof value === "string" ? (
              <Field label={id}>
                <input className="control" value={value} onChange={(e) => change(e.target.value)} />
              </Field>
            ) : (
              <JsonField label={id} value={value} change={change} />
            )
          }
        />
        <section className="surface">
          <div className="mb-3 flex items-center gap-2">
            <h2 className="font-semibold">方块组件</h2>
            <span className="chip">{names.length}</span>
            <button
              type="button"
              className="action primary ml-auto"
              onClick={() => {
                setSearch("");
                setPanel("components");
              }}
            >
              <Plus size={16} />
              添加组件
            </button>
          </div>
          {!names.length && (
            <p className="py-4 text-sm text-zinc-400">添加组件来设置挖掘、发光或碰撞属性。</p>
          )}
          <div className="space-y-2">
            {names.map((id) => (
              <ComponentCard
                key={id}
                id={id}
                label={catalog[id]?.label ?? id}
                summary={digest(components[id], valueLabels)}
                removeLabel={"移除" + (catalog[id]?.label ?? id)}
                remove={() => setComponent(id, undefined)}
              >
                <ComponentField
                  id={id}
                  value={components[id]}
                  change={(v) => setComponent(id, v)}
                  code={() => navigate("blocks", "code")}
                />
              </ComponentCard>
            ))}
          </div>
        </section>
      </div>
      {panel === "loot" && (
        <CreateDefinition
          kind="loot_tables"
          bind={{ path, doc }}
          onClose={() => setPanel(null)}
          onCreated={() => setPanel(null)}
        />
      )}
      {panel === "components" && (
        <Panel title="添加方块组件" layout="picker" onClose={() => setPanel(null)}>
          <div className="space-y-3 p-4">
            <input
              type="search"
              aria-label="搜索方块组件"
              className="control w-full"
              placeholder="搜索组件名称或 ID"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <div className="grid gap-2 sm:grid-cols-2">
              {Object.entries(catalog)
                .filter(([id, spec]) => (id + spec.label).includes(search.trim().toLowerCase()))
                .map(([id, spec]) => (
                  <button
                    key={id}
                    type="button"
                    disabled={id in components}
                    className="rounded-xl border border-ink/10 p-3 text-left hover:border-emerald-400/50 disabled:opacity-50"
                    onClick={() => {
                      setComponent(id, spec.initial);
                      setPanel(null);
                    }}
                  >
                    <strong className="font-medium">{spec.label}</strong>
                    {id in components && <span className="chip ml-2">已添加</span>}
                    <code className="mt-1 block break-all text-xs text-zinc-400">{id}</code>
                  </button>
                ))}
            </div>
          </div>
        </Panel>
      )}
    </div>
  );
}
