import type { ReactNode } from "react";
import { Field, NumberField } from "./DefinitionForm.js";
import { AddName, RowActions, ValuesField, without } from "./DefinitionControls.js";
import { JsonField } from "./ComponentOptions.js";
import { MolangButton } from "./MolangEditor.js";
import { obj, str, rows, isRow, type Row } from "./blockLoot.js";

const traits: Record<string, string[]> = {
  "minecraft:placement_direction": [
    "cardinal_direction",
    "facing_direction",
    "corner_and_cardinal_direction",
  ],
  "minecraft:placement_position": ["block_face", "vertical_half"],
  "minecraft:connection": ["cardinal_connections"],
  "minecraft:multi_block": ["multi_block_part"],
};
const initial: Row = {
  boolean: [false, true],
  number: [0, 1],
  string: ["off", "on"],
  range: { values: { min: 0, max: 1 } },
};
function StateField({ value, change }: { value: unknown; change: (v: unknown) => void }) {
  const type = Array.isArray(value) ? typeof value[0] : "range";
  const range = obj(obj(value).values);
  if (!Object.hasOwn(initial, type) || (type === "range" && !isRow(obj(value).values)))
    return <JsonField label="状态值" value={value} change={change} />;
  return (
    <>
      <select
        className="control w-full"
        aria-label="状态类型"
        value={type}
        onChange={(e) => change(initial[e.target.value])}
      >
        <option value="boolean">布尔</option>
        <option value="string">字符串</option>
        <option value="number">整数</option>
        <option value="range">整数范围</option>
      </select>
      {type === "boolean" && Array.isArray(value) ? (
        <Field label="默认值">
          <select
            className="control"
            value={String(value[0])}
            onChange={(e) => change([e.target.value === "true", e.target.value !== "true"])}
          >
            <option value="false">false</option>
            <option value="true">true</option>
          </select>
        </Field>
      ) : Array.isArray(value) ? (
        <ValuesField integer={type === "number"} values={value} change={change} />
      ) : (
        <div className="grid grid-cols-2 gap-2">
          {["min", "max"].map((k) => (
            <NumberField
              key={k}
              label={k === "min" ? "下限" : "上限"}
              value={Number(range[k])}
              min={k === "min" ? Number(range.max) - 15 : Number(range.min)}
              max={k === "min" ? Number(range.max) : Number(range.min) + 15}
              onChange={(n) => change({ ...obj(value), values: { ...range, [k]: n } })}
            />
          ))}
        </div>
      )}
    </>
  );
}

export function BlockVariants({
  body,
  change,
  catalog,
  field,
}: {
  body: Row;
  change: (patch: Row) => void;
  catalog: Record<string, { label: string; initial: unknown }>;
  field: (id: string, value: unknown, change: (v: unknown) => void) => ReactNode;
}) {
  const description = obj(body.description);
  const states = obj(description.states);
  const active = obj(description.traits);
  const list = body.permutations ?? [];
  function set(key: string, next: Row) {
    change({ description: { ...description, [key]: Object.keys(next).length ? next : undefined } });
  }
  function permutations(next: Row[]) {
    change({ permutations: next.length ? next : undefined });
  }
  const options: typeof catalog = {
    ...catalog,
    "minecraft:geometry": { label: "几何模型", initial: "minecraft:geometry.full_block" },
    "minecraft:material_instances": {
      label: "材质",
      initial: { "*": { texture: "stone", render_method: "opaque" } },
    },
    "minecraft:loot": { label: "战利品表", initial: "loot_tables/blocks/stone.json" },
  };
  const first = Object.keys(states)[0];
  return (
    <section className="surface space-y-4">
      <h2 className="font-semibold">方块状态与特性</h2>
      <p className="text-xs text-zinc-400">
        每个状态最多 16 个取值，首项是默认值。下方排列按顺序覆盖组件。
      </p>
      {Object.entries(states).map(([key, value]) => (
        <div key={key} className="space-y-2 border-t border-ink/10 pt-2">
          <div className="flex items-center justify-between">
            <code className="break-all text-sm">{key}</code>
            <button
              type="button"
              className="action danger"
              onClick={() => set("states", without(states, key))}
            >
              移除状态
            </button>
          </div>
          <StateField value={value} change={(v) => set("states", { ...states, [key]: v })} />
        </div>
      ))}
      <AddName
        label="添加状态"
        entries={states}
        namespaced
        placeholder={str(description.identifier).split(":")[0] + ":active"}
        add={(key) => set("states", { ...states, [key]: initial.boolean })}
      />
      {Object.entries(active).map(([id, raw]) => {
        const trait = obj(raw);
        const enabled = Array.isArray(trait.enabled_states) ? trait.enabled_states : [];
        const patch = (fields: Row) => set("traits", { ...active, [id]: { ...trait, ...fields } });
        return (
          <div key={id} className="space-y-2 border-t border-ink/10 pt-2 text-sm">
            <div className="flex items-center justify-between">
              <code className="break-all">{id}</code>
              <button
                type="button"
                className="action danger"
                onClick={() => set("traits", without(active, id))}
              >
                移除特性
              </button>
            </div>
            {traits[id] ? (
              traits[id].map((name) => {
                const key = "minecraft:" + name;
                return (
                  <label key={key} className="flex gap-2">
                    <input
                      type={id === "minecraft:placement_direction" ? "radio" : "checkbox"}
                      checked={enabled.includes(key)}
                      disabled={
                        id !== "minecraft:placement_direction" &&
                        enabled.length === 1 &&
                        enabled[0] === key
                      }
                      onChange={(e) =>
                        patch({
                          enabled_states:
                            id === "minecraft:placement_direction"
                              ? [key]
                              : e.target.checked
                                ? [...enabled, key]
                                : enabled.filter((s) => s !== key),
                        })
                      }
                    />
                    {key}
                  </label>
                );
              })
            ) : (
              <JsonField
                label="特性"
                value={raw}
                change={(v) => set("traits", { ...active, [id]: v })}
              />
            )}
            {id === "minecraft:placement_direction" && (
              <NumberField
                label="Y 轴旋转偏移（度）"
                step={90}
                max={270}
                value={Number(trait.y_rotation_offset ?? 0)}
                onChange={(n) => patch({ y_rotation_offset: n })}
              />
            )}
            {id === "minecraft:multi_block" && (
              <>
                <Field label="延伸方向">
                  <select
                    className="control"
                    value={str(trait.direction)}
                    onChange={(e) => patch({ direction: e.target.value })}
                  >
                    {["up", "down", "north", "south", "east", "west"].map((d) => (
                      <option key={d}>{d}</option>
                    ))}
                  </select>
                </Field>
                <NumberField
                  label="方块数"
                  min={2}
                  max={4}
                  value={Number(trait.parts ?? 2)}
                  onChange={(n) => patch({ parts: n })}
                />
                <p className="text-xs text-amber-300">
                  基础 movable 需设置为 popped 或 immovable。仅可搭配 cardinal_direction 放置特性。
                </p>
              </>
            )}
          </div>
        );
      })}
      <select
        value=""
        className="control w-full"
        aria-label="添加特性"
        onChange={(e) => {
          const key = e.target.value;
          set("traits", {
            ...active,
            [key]: {
              enabled_states: ["minecraft:" + traits[key]![0]],
              ...(key === "minecraft:multi_block" && { direction: "up" }),
            },
          });
        }}
      >
        <option value="" disabled>
          ＋ 添加特性
        </option>
        {Object.keys(traits).map((id) => (
          <option key={id} disabled={id in active}>
            {id}
          </option>
        ))}
      </select>
      <h3 className="font-semibold">条件排列 · permutations</h3>
      {rows(list) ? (
        <>
          {list.map((p, i) => {
            const components = obj(p.components);
            const update = (patch: Row) =>
              permutations(list.map((row, j) => (j === i ? { ...row, ...patch } : row)));
            return (
              <div key={i} className="space-y-3 rounded-xl border border-ink/10 p-3">
                <div className="flex items-center justify-between">
                  排列 {i + 1}
                  <RowActions
                    items={list}
                    index={i}
                    label={"排列 " + (i + 1)}
                    change={permutations}
                  />
                </div>
                <div className="flex items-end gap-2">
                <Field label="Molang 条件">
                  <input
                    className="control font-mono"
                    value={str(p.condition)}
                    onChange={(e) => update({ condition: e.target.value })}
                  />
                </Field>
                <MolangButton value={str(p.condition)} states={Object.keys(states)}
                  change={(condition) => update({ condition })} />
                </div>
                {Object.entries(components).map(([id, v]) => (
                  <div key={id} className="space-y-2">
                    <div className="flex items-center justify-between">
                      <code className="break-all text-xs">{id}</code>
                      <button
                        className="action danger"
                        type="button"
                        onClick={() => update({ components: without(components, id) })}
                      >
                        移除
                      </button>
                    </div>
                    {field(id, v, (next) => update({ components: { ...components, [id]: next } }))}
                  </div>
                ))}
                <select
                  className="control w-full"
                  aria-label="添加覆盖组件"
                  value=""
                  onChange={(e) => {
                    const id = e.target.value;
                    update({
                      components: {
                        ...components,
                        [id]: obj(body.components)[id] ?? options[id]!.initial,
                      },
                    });
                  }}
                >
                  <option disabled value="">
                    ＋ 覆盖组件
                  </option>
                  {Object.entries(options).map(([id, spec]) => (
                    <option key={id} value={id} disabled={id in components}>
                      {spec.label} · {id}
                    </option>
                  ))}
                </select>
                <details>
                  <summary className="cursor-pointer text-xs">自定义组件</summary>
                  <JsonField
                    label="覆盖组件"
                    value={components}
                    change={(v) => {
                      if (isRow(v)) update({ components: v });
                    }}
                  />
                </details>
              </div>
            );
          })}
          <button
            className="action ghost-outline"
            type="button"
            onClick={() =>
              permutations([
                ...list,
                {
                  condition: first
                    ? "q.block_state('" + first + "') == " + stateLiteral(states[first])
                    : "1",
                  components: {},
                },
              ])
            }
          >
            ＋ 添加排列
          </button>
        </>
      ) : (
        <JsonField
          label="排列"
          value={list}
          change={(permutationsValue) => change({ permutations: permutationsValue })}
        />
      )}
    </section>
  );
}
function stateLiteral(value: unknown) {
  const v = Array.isArray(value) ? value.at(-1) : obj(obj(value).values).max;
  return typeof v === "string" ? "'" + v + "'" : String(v ?? 0);
}
