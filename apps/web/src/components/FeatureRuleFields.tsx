import type { ReactNode } from "react";
import { JsonField } from "./ComponentOptions.js";
import { MolangButton } from "./MolangEditor.js";
import { FeatureOptions, RemoveOption } from "./FeatureOptions.js";
import { NumberField } from "./DefinitionForm.js";
import { Choice, ListFields, TextInput } from "./FeatureFields.js";
import { type Row, isRow, obj, str } from "./blockLoot.js";
import { biomeTest, distribution, passes, surface, uniform } from "./feature.js";

const groups = { all_of: "全部满足", any_of: "任一满足", none_of: "全部不满足" };
function BiomeFilter({
  value,
  change,
}: { value: unknown; change: (v: unknown) => void }): ReactNode {
  const filter = obj(value);
  const group = Object.keys(groups).find((k) => Array.isArray(filter[k]));
  const items = group ? filter[group] : value;
  if (Array.isArray(items))
    return (
      <div className="space-y-3">
        <Choice
          label="匹配方式"
          options={group ? groups : { list: "条件列表", ...groups }}
          value={group || "list"}
          change={(key) => {
            const next = group ? { ...filter } : {};
            if (group) delete next[group];
            change({ ...next, [key]: items });
          }}
        />
        <ListFields
          label="群系条件"
          items={items}
          add={biomeTest}
          change={(next) => change(group ? { ...filter, [group]: next } : next)}
          render={(item, set) => <BiomeFilter value={item} change={set} />}
        />
      </div>
    );
  if (filter.test !== "has_biome_tag" || typeof filter.value !== "string")
    return <JsonField label="群系条件" value={value} change={change} />;
  return (
    <div className="grid gap-2 sm:grid-cols-[8rem_minmax(0,1fr)]">
      <Choice
        label="判断"
        value={str(filter.operator) || "=="}
        options={{ "==": "包含", "!=": "排除" }}
        change={(operator) => change({ ...filter, operator })}
      />
      <TextInput
        label="生物群系标签"
        list="biome-tags"
        value={filter.value}
        change={(v) => change({ ...filter, value: v })}
      />
    </div>
  );
}

export function RuleConditions({ value, change }: { value: Row; change: (next: Row) => void }) {
  const filter = value["minecraft:biome_filter"];
  const save = (next: unknown) => change({ ...value, "minecraft:biome_filter": next });
  return (
    <section className="surface min-w-0 space-y-4">
      <h2 className="font-semibold">生成条件</h2>
      <Choice
        label="生成阶段"
        options={passes}
        value={str(value.placement_pass)}
        change={(placement_pass) => change({ ...value, placement_pass })}
      />
      <datalist id="biome-tags">
        {[
          "overworld",
          "nether",
          "the_end",
          "forest",
          "plains",
          "jungle",
          "birch",
          "taiga",
          "desert",
          "ocean",
          "river",
          "swamp",
          "savanna",
          "mountain",
        ].map((tag) => (
          <option key={tag} value={tag} />
        ))}
      </datalist>
      {filter === undefined ? (
        <FeatureOptions type="conditions" value={value} change={change} />
      ) : (
        <>
          <div className="flex items-center justify-between gap-2 text-xs text-zinc-400">
            minecraft:biome_filter
            <RemoveOption
              type="conditions"
              name="minecraft:biome_filter"
              value={value}
              change={change}
            />
          </div>
          <BiomeFilter value={filter} change={save} />
        </>
      )}
      {isRow(filter) && filter.test === "has_biome_tag" && (
        <button
          type="button"
          className="action ghost-outline"
          onClick={() => save({ all_of: [filter, biomeTest] })}
        >
          添加群系条件
        </button>
      )}
    </section>
  );
}

const distributions = {
  uniform: "均匀分布",
  gaussian: "高斯分布",
  inverse_gaussian: "反向高斯分布",
  triangle: "三角分布",
  fixed_grid: "固定网格",
  jittered_grid: "抖动网格",
};
function Expression({
  label,
  value,
  change,
}: { label: string; value: unknown; change: (v: unknown) => void }) {
  if (typeof value !== "string" && typeof value !== "number")
    return <JsonField label={label} value={value} change={change} />;
  return (
    <div className="flex items-end gap-2">
      <div className="min-w-0 flex-1">
        <TextInput
          label={label}
          value={String(value)}
          change={(text) => change(Number.isFinite(Number(text)) ? Number(text) : text)}
        />
      </div>
      <MolangButton value={value} change={change} />
    </div>
  );
}

function Axis({
  name,
  value,
  change,
}: { name: string; value: unknown; change: (v: unknown) => void }) {
  const range = obj(value);
  const extent = range.extent;
  const mode = isRow(value) ? str(value.distribution) : value === surface ? "surface" : "single";
  const modes: Record<string, string> = { single: "固定值或 Molang", ...distributions };
  if (name === "y") modes.surface = "跟随地表高度";
  const grid = mode.endsWith("_grid");
  const label = name.toUpperCase() + " 轴";
  if (isRow(value) && (!mode || !Array.isArray(extent) || extent.length !== 2))
    return <JsonField label={label} value={value} change={change} />;
  return (
    <div className="grid min-w-0 items-start gap-2 rounded-xl border border-ink/10 p-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <Choice
        label={label}
        options={modes}
        value={mode}
        change={(next) => {
          if (next === "single") return change(0);
          if (next === "surface") return change(surface);
          const data: Row = {
            ...(isRow(value) ? range : uniform(0, name === "y" ? 64 : 15)),
            distribution: next,
          };
          if (next.endsWith("_grid")) data.step_size ??= 1;
          else {
            delete data.step_size;
            delete data.grid_offset;
          }
          change(data);
        }}
      />
      {mode === "surface" ? (
        <p className="self-center text-xs text-zinc-400">先计算 X 和 Z，再查询地形高度。</p>
      ) : !Array.isArray(extent) ? (
        <Expression label="坐标或表达式" value={value ?? 0} change={change} />
      ) : (
        <div className="grid min-w-0 grid-cols-2 gap-2">
          {extent.map((v, index) => (
            <Expression
              key={index}
              label={index ? "上限" : "下限"}
              value={v}
              change={(next) =>
                change({ ...range, extent: extent.map((old, i) => (i === index ? next : old)) })
              }
            />
          ))}
          {typeof extent[0] === "number" &&
            typeof extent[1] === "number" &&
            extent[0] > extent[1] && (
              <p className="col-span-2 text-xs text-amber-300">下限不能高于上限。</p>
            )}
          {grid && (
            <>
              <NumberField
                label="步长"
                min={1}
                value={Number(range.step_size ?? 1)}
                onChange={(step_size) => change({ ...range, step_size })}
              />
              <NumberField
                label="偏移量"
                min={-32768}
                value={Number(range.grid_offset ?? 0)}
                onChange={(grid_offset) => change({ ...range, grid_offset })}
              />
            </>
          )}
        </div>
      )}
    </div>
  );
}

export function Distribution({ value, change }: { value: unknown; change: (v: Row) => void }) {
  if (value === undefined)
    return (
      <button type="button" className="action ghost-outline" onClick={() => change(distribution())}>
        添加生成分布
      </button>
    );
  if (!isRow(value))
    return <p className="text-sm text-amber-300">请在 JSON 中检查 distribution 对象。</p>;
  const chance = value.scatter_chance;
  const order = str(value.coordinate_eval_order) || "xzy";
  const update = (patch: Row) => change({ ...value, ...patch });
  return (
    <section className="surface min-w-0 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">生成分布</h2>
        <FeatureOptions type="distribution" value={value} change={change} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Expression
          label="尝试次数或 Molang"
          value={value.iterations ?? 1}
          change={(iterations) => update({ iterations })}
        />
        {value.coordinate_eval_order !== undefined && (
          <div className="flex items-end gap-1">
            <Choice
              label="坐标计算顺序"
              value={order}
              options={{ xyz: "XYZ", xzy: "XZY", yxz: "YXZ", yzx: "YZX", zxy: "ZXY", zyx: "ZYX" }}
              change={(coordinate_eval_order) => update({ coordinate_eval_order })}
            />
            <RemoveOption
              type="distribution"
              name="coordinate_eval_order"
              value={value}
              change={change}
            />
          </div>
        )}
      </div>
      {chance !== undefined && (
        <div className="grid gap-2 sm:grid-cols-2">
          <Choice
            label="整组生成概率"
            value={isRow(chance) ? "fraction" : "percent"}
            options={{ percent: "百分比或 Molang", fraction: "分数" }}
            change={(mode) =>
              update({
                scatter_chance:
                  mode === "fraction"
                    ? {
                        numerator: typeof chance === "number" ? Math.round(chance * 100) : 10000,
                        denominator: 10000,
                      }
                    : (100 * Number(obj(chance).numerator)) / Number(obj(chance).denominator),
              })
            }
          />
          {isRow(chance) ? (
            <div className="grid grid-cols-2 gap-2">
              <NumberField
                label="分子"
                max={Number(chance.denominator)}
                value={Number(chance.numerator)}
                onChange={(numerator) => update({ scatter_chance: { ...chance, numerator } })}
              />
              <NumberField
                label="分母"
                min={Math.max(1, Number(chance.numerator))}
                value={Number(chance.denominator)}
                onChange={(denominator) => update({ scatter_chance: { ...chance, denominator } })}
              />
            </div>
          ) : (
            <Expression
              label="概率（0–100）或表达式"
              value={chance ?? 100}
              change={(scatter_chance) => update({ scatter_chance })}
            />
          )}
          <div className="flex items-center gap-1 text-xs text-zinc-400">
            scatter_chance
            <RemoveOption type="distribution" name="scatter_chance" value={value} change={change} />
          </div>
        </div>
      )}
      {typeof value.iterations === "number" &&
        (value.iterations < 0 || !Number.isInteger(value.iterations)) && (
          <p className="text-xs text-amber-300">尝试次数应为非负整数。</p>
        )}
      {typeof chance === "number" && (chance < 0 || chance > 100) && (
        <p className="text-xs text-amber-300">生成概率应在 0 到 100 之间。</p>
      )}
      <p className="text-xs text-zinc-400">
        每组只判断一次概率。通过后执行全部尝试，坐标范围包含两端。
      </p>
      {["x", "y", "z"].map((name) => (
        <Axis key={name} name={name} value={value[name]} change={(v) => update({ [name]: v })} />
      ))}
      {value.y === surface && !order.endsWith("y") && (
        <p className="text-sm text-amber-300">跟随地表时请将 Y 放到最后计算，建议使用 XZY。</p>
      )}
    </section>
  );
}
