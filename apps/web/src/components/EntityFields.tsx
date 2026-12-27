import { Plus } from "lucide-react";
import { useState } from "react";
import { useProjectStore } from "../store/projectStore.js";
import { ComponentCard, digest } from "./ComponentCard.js";
import { ComponentOptions } from "./ComponentOptions.js";
import { Field, NumberField } from "./DefinitionForm.js";
import { LootSummary } from "./LootSummary.js";
import { Panel } from "./Panel.js";
import { type Row, isRow, rows, tablePaths } from "./blockLoot.js";
import type { EntityKind } from "./entity.js";
import { entityCatalog } from "./entityCatalog.js";
import { fieldLabels } from "./lootModel.js";

type FieldSpec = {
  label: string;
  initial: number | boolean | string | string[];
  min?: number;
  max?: number;
  integer?: boolean;
  choices?: string[];
};
type Spec = { label: string; fields?: Record<string, FieldSpec>; initial?: unknown };
const difficulties = ["peaceful", "easy", "normal", "hard"];
const components: Record<string, Spec> = {
  health: {
    label: "生命值",
    fields: {
      value: { label: "初始生命值", initial: 20 },
      max: { label: "生命上限", initial: 20, min: 1 },
    },
  },
  movement: { label: "移动速度", fields: { value: { label: "速度", initial: 0.25 } } },
  attack: { label: "攻击", fields: { damage: { label: "伤害", initial: 3 } } },
  collision_box: {
    label: "碰撞箱",
    fields: {
      width: { label: "宽度", initial: 0.6 },
      height: { label: "高度", initial: 1.8 },
    },
  },
  scale: { label: "缩放", fields: { value: { label: "缩放倍率", initial: 1 } } },
  physics: {
    label: "物理",
    fields: {
      has_gravity: { label: "受重力影响", initial: true },
      has_collision: { label: "启用碰撞", initial: true },
    },
  },
  pushable: {
    label: "推动",
    fields: {
      is_pushable: { label: "可被实体推动", initial: true },
      is_pushable_by_piston: { label: "可被活塞推动", initial: true },
    },
  },
  knockback_resistance: {
    label: "击退抗性",
    fields: { value: { label: "抗性", initial: 0.5, max: 1 } },
  },
  type_family: {
    label: "实体家族",
    fields: { family: { label: "家族名（逗号分隔）", initial: ["mob"] } },
  },
  loot: { label: "死亡掉落", fields: { table: { label: "战利品表路径", initial: "" } } },
  fire_immune: { label: "免疫火焰" },
  "movement.basic": { label: "基础移动" },
  "navigation.walk": {
    label: "步行寻路",
    fields: { can_swim: { label: "允许游泳", initial: false } },
  },
  "behavior.random_stroll": {
    label: "随机漫步",
    fields: {
      priority: { label: "优先级", initial: 6, integer: true },
      speed_multiplier: { label: "速度倍率", initial: 1 },
    },
  },
};
const filters: Record<string, Spec> = {
  spawns_on_surface: { label: "地表生成" },
  spawns_underground: { label: "地下生成" },
  spawns_underwater: { label: "水下生成" },
  spawns_lava: { label: "熔岩中生成" },
  weight: {
    label: "生成权重",
    fields: { default: { label: "相对权重", initial: 10, integer: true } },
  },
  herd: {
    label: "每群数量",
    fields: {
      min_size: { label: "最少数量", initial: 1, min: 1, integer: true },
      max_size: { label: "最多数量", initial: 3, min: 1, integer: true },
    },
  },
  brightness_filter: {
    label: "亮度限制",
    fields: {
      min: { label: "最低亮度", initial: 0, max: 15, integer: true },
      max: { label: "最高亮度", initial: 15, max: 15, integer: true },
      adjust_for_weather: { label: "根据天气调整", initial: false },
    },
  },
  height_filter: {
    label: "高度限制",
    fields: {
      min: { label: "最低 Y 坐标", initial: -64, min: -32768, integer: true },
      max: { label: "最高 Y 坐标", initial: 320, min: -32768, integer: true },
    },
  },
  difficulty_filter: {
    label: "难度限制",
    fields: {
      min: { label: "最低难度", initial: "peaceful", choices: difficulties },
      max: { label: "最高难度", initial: "hard", choices: difficulties },
    },
  },
  density_limit: {
    label: "密度上限",
    fields: {
      surface: { label: "地表数量", initial: 5, integer: true },
      underground: { label: "地下数量", initial: 5, integer: true },
    },
  },
  biome_filter: {
    label: "生物群系",
    initial: { test: "has_biome_tag", operator: "==", value: "overworld" },
  },
  spawns_on_block_filter: { label: "允许的地面方块", initial: ["minecraft:grass_block"] },
  spawns_on_block_prevented_filter: { label: "排除的地面方块", initial: ["minecraft:bedrock"] },
};

function ComponentPicker({
  value,
  hasLoot,
  add,
  close,
}: {
  value: Row;
  hasLoot: boolean;
  add: (key: string) => void;
  close: () => void;
}) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("全部");
  const entries = Object.entries(entityCatalog).filter(([key, spec]) => {
    const group = key.startsWith("behavior.")
      ? "AI 行为"
      : key.startsWith("on_")
        ? "事件触发器"
        : "普通组件";
    return (
      (category === "全部" || group === category) &&
      ("minecraft:" + key + " " + spec.label).toLowerCase().includes(search.trim().toLowerCase())
    );
  });
  return (
    <Panel title={`添加实体组件 · ${entries.length}`} layout="picker" onClose={close}>
      <div className="sticky top-0 z-10 space-y-3 bg-zinc-900 p-4">
        <input
          className="control w-full"
          type="search"
          aria-label="搜索实体组件"
          placeholder="搜索中文名称或组件 ID"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div className="flex flex-wrap gap-2">
          {["全部", "普通组件", "AI 行为", "事件触发器"].map((group) => (
            <button
              key={group}
              type="button"
              aria-pressed={category === group}
              className={category === group ? "action primary" : "action ghost-outline"}
              onClick={() => setCategory(group)}
            >
              {group}
            </button>
          ))}
        </div>
      </div>
      <div className="grid gap-2 px-4 pb-4 sm:grid-cols-2">
        {entries.map(([key, spec]) => {
          const id = "minecraft:" + key;
          const reason = Object.hasOwn(value, id)
            ? "已添加"
            : key === "loot" && !hasLoot
              ? "请先创建战利品表"
              : "";
          return (
            <button
              key={id}
              type="button"
              disabled={!!reason}
              className="rounded-xl border border-ink/10 p-3 text-left hover:border-emerald-400/50 disabled:opacity-50"
              onClick={() => add(key)}
            >
              <strong className="font-medium">{spec.label}</strong>
              {reason && <span className="chip ml-2">{reason}</span>}
              <code className="mt-1 block break-all text-xs text-zinc-400">{id}</code>
            </button>
          );
        })}
        {!entries.length && <p className="text-sm text-zinc-400">没有匹配的组件。</p>}
      </div>
    </Panel>
  );
}

function initialValue(spec: Spec) {
  return (
    spec.initial ??
    Object.fromEntries(
      Object.entries(spec.fields ?? {}).map(([name, field]) => [name, field.initial]),
    )
  );
}

function ValueField({
  field,
  value,
  change,
}: {
  field: FieldSpec;
  value: unknown;
  change: (next: unknown) => void;
}) {
  const { label, initial, choices } = field;
  if (value === undefined) {
    return (
      <button type="button" className="action ghost-outline" onClick={() => change(initial)}>
        ＋ 设置{label}
      </button>
    );
  }
  const current = value;
  if (typeof initial === "number" && typeof current === "number")
    return (
      <NumberField
        label={label}
        value={current}
        min={field.min}
        max={field.max}
        step={field.integer ? 1 : "any"}
        onChange={change}
      />
    );
  if (typeof initial === "boolean" && typeof current === "boolean")
    return (
      <label data-field={label} className="flex items-center gap-2 text-sm text-zinc-300">
        <input
          type="checkbox"
          className="accent-emerald-500"
          checked={current}
          onChange={(e) => change(e.target.checked)}
        />
        {label}
      </label>
    );
  if (choices && typeof current === "string")
    return (
      <Field label={label}>
        <select className="control" value={current} onChange={(e) => change(e.target.value)}>
          {!choices.includes(current) && (
            <option value={current} disabled>
              {current}
            </option>
          )}
          {choices.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </Field>
    );
  const list = Array.isArray(initial);
  if (
    list
      ? Array.isArray(current) && current.every((v) => typeof v === "string")
      : typeof current === "string"
  ) {
    const text = Array.isArray(current) ? current.join(", ") : String(current);
    return (
      <Field label={label}>
        <input
          className="control min-w-0"
          key={text}
          defaultValue={text}
          spellCheck={false}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
          onBlur={(e) => {
            const input = e.currentTarget;
            const next = input.value.trim();
            const items = next
              .split(/[,，]/)
              .map((s) => s.trim())
              .filter(Boolean);
            if (!next || (list && !items.length)) input.value = text;
            else if (next !== text) change(list ? items : next);
          }}
        />
      </Field>
    );
  }
  return <span className="text-xs text-amber-300">{label} 使用了其他格式，请在 JSON 中修改。</span>;
}

function FieldSet({
  spec,
  value,
  change,
}: { spec: Spec; value: Row; change: (next: Row) => void }) {
  const fields = spec.fields ?? {};
  const min = value.min ?? value.min_size ?? value.value;
  const max = value.max ?? value.max_size;
  const reversed =
    typeof min === "number" && typeof max === "number"
      ? min > max
      : typeof min === "string" &&
        typeof max === "string" &&
        difficulties.indexOf(min) > difficulties.indexOf(max);
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        {Object.entries(fields).map(([key, field]) => (
          <ValueField
            key={key}
            field={field}
            value={value[key]}
            change={(v) => change({ ...value, [key]: v })}
          />
        ))}
      </div>
      {reversed && (
        <p role="alert" className="text-xs text-amber-300">
          起始值超过上限，请调整范围。
        </p>
      )}
    </>
  );
}

function BiomeFilter({ value, change }: { value: unknown; change: (next: unknown) => void }) {
  if (rows(value))
    return value.map((entry, i) => (
      <BiomeFilter
        key={i}
        value={entry}
        change={(v) => change(value.map((item, j) => (j === i ? v : item)))}
      />
    ));
  if (isRow(value)) {
    if (value.test === "has_biome_tag" && typeof value.value === "string")
      return (
        <FieldSet
          spec={{
            label: "群系标签",
            fields: {
              operator: { label: "匹配方式", initial: "==", choices: ["==", "!="] },
              value: { label: "群系标签", initial: "overworld" },
            },
          }}
          value={value}
          change={change}
        />
      );
    const groups = Object.entries({
      all_of: "全部满足",
      any_of: "任一满足",
      none_of: "全部不满足",
    }).filter(([key]) => rows(value[key]));
    if (groups.length)
      return groups.map(([key, label]) => (
        <div key={key} className="space-y-3 border-l border-ink/10 pl-3">
          <p className="text-xs text-zinc-400">{label}</p>
          <BiomeFilter value={value[key]} change={(next) => change({ ...value, [key]: next })} />
        </div>
      ));
  }
  return <p className="text-xs text-zinc-400">此群系条件请在 JSON 中修改。</p>;
}

export function EntityFields({
  kind,
  value,
  change,
  code,
}: {
  kind: EntityKind;
  value: Row;
  change: (next: Row) => void;
  code: () => void;
}) {
  const snapshot = useProjectStore((s) => s.snapshot);
  const [picking, setPicking] = useState(false);
  const entity = kind === "entities";
  const tables = entity ? tablePaths(snapshot).map((path) => path.slice(3)) : [];
  const catalog = entity ? components : filters;
  const label = entity ? "组件" : "生成条件";
  const available = Object.entries(filters).filter(
    ([key]) => !Object.hasOwn(value, `minecraft:${key}`),
  );
  function add(key: string) {
    const spec = catalog[key] ?? entityCatalog[key];
    if (!spec) return;
    const initial = key === "loot" ? { table: tables[0] } : initialValue(spec);
    change({ ...value, [`minecraft:${key}`]: initial });
    setPicking(false);
  }
  return (
    <>
      {entity ? (
        <button type="button" className="action primary" onClick={() => setPicking(true)}>
          <Plus size={16} />
          添加组件
        </button>
      ) : (
        <select
          className="control w-full"
          aria-label="添加生成条件"
          value=""
          disabled={!available.length}
          onChange={(e) => add(e.target.value)}
        >
          <option value="" disabled>
            ＋ 添加生成条件
          </option>
          {available.map(([key, spec]) => (
            <option key={key} value={key}>
              {spec.label} · {key}
            </option>
          ))}
        </select>
      )}
      {picking && (
        <ComponentPicker
          value={value}
          hasLoot={!!tables.length}
          add={add}
          close={() => setPicking(false)}
        />
      )}
      {Object.entries(value).map(([id, data]) => {
        const key = id.startsWith("minecraft:") ? id.slice(10) : "";
        const spec = Object.hasOwn(catalog, key) ? catalog[key] : undefined;
        const definition =
          entity && Object.hasOwn(entityCatalog, key) ? entityCatalog[key] : undefined;
        const set = (next: unknown) => change({ ...value, [id]: next });
        const names: Record<string, string> = { ...fieldLabels };
        for (const [name, field] of Object.entries(spec?.fields ?? {})) names[name] = field.label;
        return (
          <ComponentCard
            key={id}
            id={id}
            label={spec?.label ?? definition?.label ?? `其他${label}`}
            summary={digest(data, names)}
            removeLabel={`移除 ${spec?.label ?? definition?.label ?? id}`}
            remove={() => {
              const next = { ...value };
              delete next[id];
              change(next);
            }}
          >
            {key === "biome_filter" && !entity ? (
              <BiomeFilter value={data} change={set} />
            ) : spec && Array.isArray(spec.initial) ? (
              <ValueField
                field={{ label: "方块 ID（逗号分隔）", initial: [] }}
                value={data}
                change={set}
              />
            ) : entity && key === "loot" && isRow(data) && tables.length ? (
              <>
                <ValueField
                  field={{ label: "战利品表", initial: tables[0]!, choices: tables }}
                  value={data.table}
                  change={(table) => set({ ...data, table })}
                />
                {typeof data.table === "string" && data.table && (
                  <LootSummary path={"BP/" + data.table} />
                )}
              </>
            ) : !entity && key === "herd" && spec && rows(data) && data.length ? (
              data.map((herd, index) => (
                <FieldSet
                  key={index}
                  spec={spec}
                  value={herd}
                  change={(next) => set(data.map((entry, i) => (i === index ? next : entry)))}
                />
              ))
            ) : definition && isRow(data) ? (
              <>
                {spec?.fields && <FieldSet spec={spec} value={data} change={set} />}
                <ComponentOptions
                  id={id}
                  spec={definition}
                  value={data}
                  change={set}
                  handled={spec?.fields}
                />
              </>
            ) : spec?.fields && isRow(data) ? (
              <FieldSet spec={spec} value={data} change={set} />
            ) : spec && isRow(data) && !Object.keys(data).length ? (
              <span className="chip">已启用</span>
            ) : (
              <button className="action text-xs text-emerald-300" type="button" onClick={code}>
                在 JSON 中编辑
              </button>
            )}
          </ComponentCard>
        );
      })}
    </>
  );
}
