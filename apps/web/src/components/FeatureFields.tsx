import { ArrowUp, Plus, Trash2 } from "lucide-react";
import type { ReactNode } from "react";
import { JsonField } from "./ComponentOptions.js";
import { Field, NumberField } from "./DefinitionForm.js";
import { FeatureOptions, RemoveOption } from "./FeatureOptions.js";
import { type Row, isRow, str } from "./blockLoot.js";
import { type Template, featureBody, oreRule, templates } from "./feature.js";
import { catalog } from "./featureCatalog.js";

export function TextInput({
  label,
  value,
  list,
  change,
}: {
  label: string;
  value: string;
  list?: string;
  change: (text: string) => void;
}) {
  return (
    <Field label={label}>
      <input
        className="control w-full"
        list={list}
        key={value}
        defaultValue={value}
        spellCheck={false}
        autoCapitalize="off"
        placeholder={list ? "从项目中选择或输入 ID" : undefined}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
        onBlur={(e) => {
          const next = e.target.value.trim();
          if (!next) e.target.value = value;
          else if (next !== value) change(next);
        }}
      />
    </Field>
  );
}

export function Choice({
  label,
  value,
  options,
  change,
}: {
  label: string;
  value: string;
  options: Record<string, string>;
  change: (v: string) => void;
}) {
  return (
    <Field label={label}>
      <select className="control w-full" value={value} onChange={(e) => change(e.target.value)}>
        {!Object.hasOwn(options, value) && (
          <option value={value} disabled>
            {value || "请选择"}
          </option>
        )}
        {Object.entries(options).map(([id, title]) => (
          <option key={id} value={id}>
            {title}
          </option>
        ))}
      </select>
    </Field>
  );
}

export function ListFields({
  label,
  items,
  add,
  change,
  render,
  ordered,
}: {
  label: string;
  items: unknown[];
  add: unknown;
  change: (items: unknown[]) => void;
  render: (item: unknown, set: (v: unknown) => void, index: number) => ReactNode;
  ordered?: boolean;
}) {
  return (
    <div className="min-w-0 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-1">
        <h3 className="text-sm font-medium">
          {label} · {items.length}
        </h3>
        <button
          type="button"
          className="action ghost-outline text-xs"
          onClick={() => change([...items, add])}
        >
          <Plus size={14} />
          添加{label}
        </button>
      </div>
      {items.map((item, index) => (
        <div key={index} className="flex items-start gap-1 rounded-xl border border-ink/10 p-2">
          <div className="min-w-0 flex-1">
            {render(item, (v) => change(items.map((old, i) => (i === index ? v : old))), index)}
          </div>
          <div className="flex flex-col">
            <button
              type="button"
              className="action danger px-2"
              aria-label={"删除" + label + (index + 1)}
              disabled={items.length === 1}
              onClick={() => change(items.filter((_, i) => i !== index))}
            >
              <Trash2 size={15} />
            </button>
            {ordered && index > 0 && (
              <button
                type="button"
                className="action px-2"
                aria-label={"上移" + label + (index + 1)}
                onClick={() => {
                  const next = [...items];
                  next.splice(index, 1);
                  next.splice(index - 1, 0, item);
                  change(next);
                }}
              >
                <ArrowUp size={15} />
              </button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

const labels: Record<string, string> = {
  branch_block: "枝条方块",
  one_branch: "单枝",
  two_branches: "双枝",
  two_branches_and_trunk: "双枝与主干",
  value: "数值",
  max_length: "最大长度",
  max_width: "最大宽度",
  min_footprint: "最小连通面积",
  twistiness: "弯曲程度",
  carve_depth: "雕刻深度",
  fill_depth: "填充深度",
  surface_block: "地表方块",
  fill_block: "填充方块",
  ore_block: "矿石方块",
  max_empty_corners: "允许的空角数量",
  filler: "内部填充",
  inner_layer: "内层",
  alternate_inner_layer: "替代内层",
  middle_layer: "中层",
  outer_layer: "外层",
  inner_placements: "内部装饰方块",
  min_outer_wall_distance: "最小外壁距离",
  max_outer_wall_distance: "最大外壁距离",
  min_distribution_points: "最少分布点",
  max_distribution_points: "最多分布点",
  min_point_offset: "最小点偏移",
  max_point_offset: "最大点偏移",
  crack_point_offset: "裂缝点偏移",
  generate_crack_chance: "裂缝生成概率",
  base_crack_size: "基础裂缝宽度",
  noise_multiplier: "噪声倍率",
  use_potential_placements_chance: "内部装饰概率",
  use_alternate_layer0_chance: "替代内层概率",
  placements_require_layer0_alternate: "仅在替代内层放置装饰",
  invalid_blocks_threshold: "无效方块阈值",
  search_radius: "搜索半径",
  search_range: "搜索范围",
  can_place_on_floor: "允许放在地面",
  can_place_on_ceiling: "允许放在顶面",
  can_place_on_wall: "允许放在墙上",
  chance_of_spreading: "扩散概率",
  tip_block: "顶端方块",
  frustum_block: "过渡方块",
  middle_block: "中段方块",
  height_range: "高度范围",
  placement_radius_around_floor: "地面周围放置半径",
  placement_probability_per_valid_position: "有效位置放置概率",
  exposed_face: "裸露面",
  search_volume: "搜索范围偏移",
  search_axis: "搜索方向",
  feature_to_place: "目标地物 ID",
  feature_to_snap: "吸附地物 ID",
  vertical_search_range: "垂直搜索范围",
  fill_with: "洞穴填充方块",
  replace_air_with: "空气替换方块",
  weighted_heights: "加权高度",
  max_depth: "最大浸没深度",
  decoration_chance: "装饰概率",
  canopy_offset: "树冠偏移",
  min: "最小值",
  max: "最大值",
  num_clusters: "簇数量",
  cluster_radius: "簇半径",
  lean_height: "倾斜高度",
  lean_steps: "倾斜步数",
  trunk_lean: "树干倾斜",
  allow_diagonal_growth: "允许斜向生长",
  branch_length: "分枝长度",
  branch_chance: "分枝概率",
  branch_position: "分枝位置",
  branches: "分枝",
  branch_horizontal_length: "分枝水平长度",
  branch_start_offset_from_top: "起点距顶部偏移",
  branch_end_offset_from_top: "终点距顶部偏移",
  log_length: "倒木长度",
  variance: "高度变化量",
  scale: "缩放",
  slope: "斜率",
  density: "密度",
  min_altitude_factor: "最小高度比例",
  width_scale: "宽度缩放",
  foliage_altitude_factor: "叶片高度比例",
  height_rand_a: "随机高度 A",
  height_rand_b: "随机高度 B",
  branch_steps: "分枝步数",
  branch_slope: "分枝斜率",
  branch_interval: "分枝间隔",
  branch_altitude_factor: "分枝高度比例",
  rise: "上升量",
  run: "水平距离",
  canopy_size: "树冠尺寸",
  height: "高度",
  radius: "半径",
  wide_bottom_layer_hole_chance: "底层空隙概率",
  corner_hole_chance: "角落空隙概率",
  hanging_leaves_chance: "垂叶概率",
  hanging_leaves_extension_chance: "垂叶延伸概率",
  hanging_block: "悬挂方块",
  hanging_block_placement_chance: "悬挂方块概率",
  base_radius: "基础半径",
  radius_step_modifier: "半径变化系数",
  core_width: "核心宽度",
  outer_radius: "外层半径",
  inner_radius: "内层半径",
  lower_offset: "下方偏移",
  upper_offset: "上方偏移",
  max_radius: "最大半径",
  max_root_width: "根系最大宽度",
  max_root_length: "根系最大长度",
  root_block: "树根方块",
  muddy_root_block: "泥中树根",
  mud_block: "泥方块",
  y_offset: "垂直偏移",
  roots_may_grow_through: "树根可穿过的方块",
  above_root_block: "根部上方方块",
  above_root_chance: "根部上方装饰概率",
  places_block: "放置方块",
  may_replace: "可替换方块",
  count: "矿脉大小",
  replace_rules: "替换规则",
  enforce_placement_rules: "遵守放置规则",
  enforce_survivability_rules: "遵守存活规则",
  randomize_rotation: "随机旋转",
  trunk: "树干",
  trunk_block: "树干方块",
  trunk_height: "树干高度",
  trunk_width: "树干宽度",
  base: "基础高度",
  intervals: "随机增量区间",
  min_height_for_canopy: "树冠最低高度",
  random_spread_canopy: "随机扩展树冠",
  canopy: "树冠",
  canopy_height: "树冠高度",
  canopy_radius: "树冠半径",
  leaf_placement_attempts: "树叶放置次数",
  leaf_blocks: "树叶方块",
  leaf_block: "树叶方块",
  base_block: "基底方块",
  may_grow_on: "允许生长的地面",
  may_grow_through: "可穿过方块",
  range_min: "最小值",
  range_max: "最大值",
  growth_direction: "生长方向",
  height_distribution: "高度分布",
  body_blocks: "茎部方块",
  head_blocks: "顶端方块",
  age: "顶端年龄",
  allow_water: "允许在水中放置",
  vegetation_feature: "植被地物 ID",
  ground_block: "地面方块",
  replaceable_blocks: "可替换方块",
  surface: "生长表面",
  depth: "地面厚度",
  vertical_range: "垂直搜索范围",
  horizontal_radius: "水平半径",
  vegetation_chance: "植被概率（0–1）",
  extra_deep_block_chance: "额外加深概率（0–1）",
  extra_edge_column_chance: "边缘扩展概率（0–1）",
  waterlogged: "含水",
  structure_name: "结构 ID",
  adjustment_radius: "调整半径（0–16）",
  facing_direction: "朝向",
  rotate_around_center: "绕中心旋转",
  constraints: "放置限制",
  block_intersection: "方块相交限制",
  block_allowlist: "允许相交的方块",
  places_feature: "子地物 ID",
  features: "子地物",
  project_input_to_floor: "贴合地表",
  name: "方块 ID",
  states: "方块状态",
  block: "方块",
  weight: "权重",
};
const choices: Record<string, Record<string, string>> = {
  search_axis: { "+x": "+X", "-x": "−X", "+y": "+Y", "-y": "−Y", "+z": "+Z", "-z": "−Z" },
  exposed_face: { up: "上", down: "下", north: "北", south: "南", east: "东", west: "西" },
  direction: { UP: "上", DOWN: "下", NORTH: "北", SOUTH: "南", EAST: "东", WEST: "西" },
  early_out: { none: "全部执行", first_failure: "首次失败时停止", first_success: "首次成功时停止" },
  step_direction: { down: "向下", up: "向上", out: "向外", away: "远离起点" },
  growth_direction: { UP: "向上", DOWN: "向下" },
  surface: { floor: "地面", ceiling: "顶面" },
  facing_direction: { random: "随机", north: "北", south: "南", west: "西", east: "东" },
};
const weighted: Row = {
  leaf_blocks: "minecraft:oak_leaves",
  head_blocks: "minecraft:cactus",
  body_blocks: "minecraft:cactus",
  height_distribution: { range_min: 1, range_max: 3 },
};
const blockLists = [
  "inner_placements",
  "can_place_on",
  "allowed_surface_blocks",
  "may_place_on",
  "top",
  "bottom",
  "north",
  "east",
  "south",
  "west",
  "all",
  "sides",
  "diagonal",
  "roots_may_grow_through",
  "may_replace",
  "base_block",
  "may_grow_on",
  "may_grow_through",
  "replaceable_blocks",
  "block_allowlist",
];

function Parameter({
  name,
  value,
  type,
  change,
}: {
  name: string;
  value: unknown;
  type: string;
  change: (next: unknown) => void;
}): ReactNode {
  const label = labels[name] ?? catalog[type]?.[name]?.label ?? name;
  if (name === "width_modifier" && (typeof value === "number" || typeof value === "string"))
    return (
      <TextInput
        label={label + "或 Molang"}
        value={String(value)}
        change={(text) => change(Number.isFinite(Number(text)) ? Number(text) : text)}
      />
    );
  if (typeof value === "boolean")
    return (
      <label className="flex items-center gap-2 text-sm text-zinc-300">
        <input
          type="checkbox"
          className="accent-emerald-500"
          checked={value}
          onChange={(e) => change(e.target.checked)}
        />
        {label}
      </label>
    );
  if (typeof value === "number") {
    const chance =
      (name.endsWith("_chance") && name !== "skip_carve_chance") ||
      [
        "discard_chance_on_air_exposure",
        "foliage_altitude_factor",
        "min_altitude_factor",
        "chance_of_spreading",
        "placement_probability_per_valid_position",
      ].includes(name);
    const limits: Record<string, number> = {
      placement_radius_around_floor: 8,
      min_outer_wall_distance: 10,
      max_outer_wall_distance: 20,
      min_distribution_points: 10,
      max_distribution_points: 20,
      min_point_offset: 10,
      max_point_offset: 10,
      crack_point_offset: 10,
      adjustment_radius: 16,
      min_sides_must_attach: 4,
    };
    const positive = [
      "count",
      "placement_radius_around_floor",
      "required_successes",
      "skip_carve_chance",
      "max_width",
      "max_length",
      "min_footprint",
      "search_range",
      "vertical_search_range",
      "search_radius",
      "trunk_height",
      "trunk_width",
      "intervals",
      "leaf_placement_attempts",
      "vertical_range",
      "base",
      "min_sides_must_attach",
      "max_depth",
      "num_clusters",
      "rise",
      "run",
      "core_width",
      "max_root_length",
      "max_root_width",
      "canopy_size",
      "variance",
      "height_rand_a",
      "height_rand_b",
    ].includes(name);
    return (
      <NumberField
        label={label}
        value={value}
        min={
          positive
            ? 1
            : chance ||
                limits[name] ||
                [
                  "cluster_radius",
                  "weight",
                  "min_width",
                  "radius",
                  "outer_radius",
                  "inner_radius",
                  "base_radius",
                ].includes(name)
              ? 0
              : -Number.MAX_VALUE
        }
        max={chance ? 1 : limits[name]}
        step={
          positive ||
          limits[name] ||
          name.endsWith("_height_diff") ||
          ["ground_level", "max_steepness", "height_limit", "max_empty_corners"].includes(name)
            ? 1
            : "any"
        }
        onChange={change}
      />
    );
  }
  if (typeof value === "string") {
    const options =
      type === "snap_to_surface" && name === "surface"
        ? { ...choices.surface, wall: "墙面", random_horizontal: "随机水平面" }
        : choices[name];
    if (options) return <Choice label={label} value={value} options={options} change={change} />;
    const list =
      name.endsWith("_feature") || name === "feature_to_snap" || name === "feature_to_place"
        ? "feature-ids"
        : name === "structure_name"
          ? "structure-ids"
          : name.endsWith("block") ||
              name === "name" ||
              name.endsWith("_layer") ||
              ["fill_with", "filler", "replace_air_with"].includes(name)
            ? "feature-blocks"
            : undefined;
    return <TextInput label={label} value={value} list={list} change={change} />;
  }
  if (Array.isArray(value)) {
    if (
      name === "decoration_blocks_sequence" ||
      (type === "poplar_canopy" && name === "radius") ||
      name === "weighted_heights"
    ) {
      const sequence = name === "decoration_blocks_sequence";
      return (
        <ListFields
          label={label}
          items={value}
          ordered={sequence}
          change={change}
          add={sequence ? { block: "minecraft:vine", count: 1 } : { value: 2, weight: 1 }}
          render={(item, set) =>
            isRow(item) ? (
              <FeatureFields type={name} value={item} change={set} />
            ) : (
              <JsonField label={label} value={item} change={set} />
            )
          }
        />
      );
    }
    if (type === "search_volume" && value.length === 3 && value.every((n) => typeof n === "number"))
      return (
        <div className="grid grid-cols-3 gap-2">
          {value.map((n, i) => (
            <NumberField
              key={i}
              label={label + " " + "XYZ"[i]}
              value={n}
              min={-32768}
              onChange={(v) => change(value.map((old, j) => (j === i ? v : old)))}
            />
          ))}
        </div>
      );
    const children = name === "features";
    const pair = children ? type === "weighted_random" : Object.hasOwn(weighted, name);
    const initial = children ? str(pair ? value[0]?.[0] : value[0]) : weighted[name];
    if (children || pair)
      return (
        <ListFields
          label={label}
          items={value}
          ordered={type === "sequence"}
          add={pair ? [initial, 1] : initial}
          change={change}
          render={(entry, set) => {
            const field = children
              ? "places_feature"
              : name === "height_distribution"
                ? "高度"
                : "block";
            if (!pair) return <Parameter type={type} name={field} value={entry} change={set} />;
            if (!Array.isArray(entry) || entry.length !== 2 || typeof entry[1] !== "number")
              return <JsonField label={label} value={entry} change={set} />;
            return (
              <div className="grid items-end gap-2 sm:grid-cols-[minmax(0,1fr)_6rem]">
                <Parameter
                  type={type}
                  name={field}
                  value={entry[0]}
                  change={(v) => set([v, entry[1]])}
                />
                <NumberField
                  label="权重"
                  min={0.000001}
                  step="any"
                  value={entry[1]}
                  onChange={(v) => set([entry[0], v])}
                />
              </div>
            );
          }}
        />
      );
    const add =
      name === "replace_rules"
        ? oreRule
        : name === "places_block"
          ? { block: "minecraft:pumpkin", weight: 1 }
          : name === "intervals"
            ? 2
            : blockLists.includes(name)
              ? "minecraft:stone"
              : undefined;
    if (add !== undefined)
      return (
        <ListFields
          label={label}
          items={value}
          add={add}
          ordered={name === "replace_rules"}
          change={change}
          render={(entry, set) =>
            isRow(entry) ? (
              <FeatureFields value={entry} type={name} change={set} />
            ) : (
              <Parameter
                name={name === "intervals" ? name : "block"}
                value={entry}
                type={type}
                change={set}
              />
            )
          }
        />
      );
  }
  if (isRow(value) && name !== "states") {
    if (typeof value.range_min === "number" && typeof value.range_max === "number") {
      const step = [
        "y_scale",
        "horizontal_radius_multiplier",
        "vertical_radius_multiplier",
        "floor_level",
      ].includes(name)
        ? "any"
        : 1;
      return (
        <fieldset className="grid min-w-0 grid-cols-2 gap-2">
          <legend className="mb-1.5 text-sm">{label}</legend>
          <NumberField
            label="最小值"
            step={step}
            min={-32768}
            max={value.range_max}
            value={value.range_min}
            onChange={(n) => change({ ...value, range_min: n })}
          />
          <NumberField
            label="最大值"
            step={step}
            min={value.range_min}
            value={value.range_max}
            onChange={(n) => change({ ...value, range_max: n })}
          />
        </fieldset>
      );
    }
    let childType = name;
    if (name === "branches" && ["acacia_trunk", "cherry_trunk", "mega_trunk"].includes(type))
      childType = type.replace("_trunk", "_branches");
    if (name === "trunk_height" && type === "acacia_trunk") childType = "acacia_height";
    if (name === "trunk_height" && ["cherry_trunk", "mega_trunk"].includes(type))
      childType = "random_height";
    return (
      <fieldset className="min-w-0 rounded-xl border border-ink/10 p-3">
        <legend className="px-1 text-sm font-medium text-emerald-300">{label}</legend>
        <FeatureFields value={value} type={childType} change={change} />
      </fieldset>
    );
  }
  return <JsonField label={label} value={value} change={change} />;
}

export function FeatureFields({
  value,
  type,
  change,
}: { value: Row; type: string; change: (row: Row) => void }) {
  const constraints = type === "constraints";
  const defaults = Object.hasOwn(templates, type) ? featureBody(type as Template, "") : {};
  const missing = Object.keys(defaults).filter(
    (name) =>
      !Object.hasOwn(value, name) &&
      !catalog[type]?.[name] &&
      name !== "distribution" &&
      !(name === "height_range" && "weighted_heights" in value),
  );
  return (
    <div className="min-w-0 space-y-3">
      <FeatureOptions value={value} type={type} change={change} />
      {missing.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {missing.map((name) => (
            <button
              key={name}
              className="action ghost-outline text-xs"
              type="button"
              onClick={() => change({ ...value, [name]: defaults[name] })}
            >
              ＋ 补充{labels[name] ?? name}
            </button>
          ))}
        </div>
      )}
      {type === "single_block" &&
        value.randomize_rotation === true &&
        isRow(value.may_attach_to) &&
        value.may_attach_to.auto_rotate === true && (
          <p className="text-xs text-amber-300">开启随机旋转时，附着面的自动旋转不会生效。</p>
        )}
      {constraints &&
        Object.entries({ grounded: "必须落地", unburied: "上方必须有空气" }).map(([key, label]) => (
          <label key={key} className="flex gap-2 text-sm text-zinc-300">
            <input
              type="checkbox"
              className="accent-emerald-500"
              checked={key in value}
              onChange={(e) => {
                const next = { ...value };
                if (e.target.checked) next[key] = {};
                else delete next[key];
                change(next);
              }}
            />
            {label}
          </label>
        ))}
      {Object.entries(value).map(([name, current]) =>
        constraints && ["grounded", "unburied"].includes(name) ? null : (
          <div key={name} className="min-w-0 space-y-1">
            {catalog[type]?.[name] && (
              <div className="border-t border-ink/8 pt-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="min-w-0 text-sm font-medium">
                    {catalog[type][name].label}
                    <code className="ml-2 break-all text-xs font-normal text-zinc-400">{name}</code>
                  </span>
                  <RemoveOption type={type} name={name} value={value} change={change} />
                </div>
                {catalog[type][name].note && (
                  <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                    {catalog[type][name].note}
                  </p>
                )}
              </div>
            )}
            <Parameter
              name={name}
              value={current}
              type={type}
              change={(v) => change({ ...value, [name]: v })}
            />
            {type === "single_block" && name === "places_block" && !Array.isArray(current) && (
              <button
                type="button"
                className="action ghost-outline text-xs"
                onClick={() => change({ ...value, places_block: [{ block: current, weight: 1 }] })}
              >
                改为加权方块列表
              </button>
            )}
            {type === "multipart_block_column" &&
              (name === "height_range" || name === "weighted_heights") && (
                <button
                  type="button"
                  className="action ghost-outline text-xs"
                  onClick={() => {
                    if (!window.confirm("切换高度模式会替换当前高度配置，确定继续？")) return;
                    const next = { ...value };
                    delete next[name];
                    if (name === "height_range") next.weighted_heights = [{ value: 4, weight: 1 }];
                    else next.height_range = defaults.height_range;
                    change(next);
                  }}
                >
                  {name === "height_range" ? "切换为加权高度" : "切换为高度范围"}
                </button>
              )}
          </div>
        ),
      )}
    </div>
  );
}
