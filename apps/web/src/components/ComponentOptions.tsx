import { X } from "lucide-react";
import { useState } from "react";
import { Field, NumberField } from "./DefinitionForm.js";
import type { Row } from "./blockLoot.js";

export type ComponentDefinition = {
  label: string;
  initial: Row;
  optional?: Row;
  choices?: Record<string, string[]>;
  note?: string;
  page?: string;
};

const labels: Record<string, string> = {
  dynamic_properties: "动态属性",
  container: "容器",
  obstruction_rule: "阻挡规则",
  accepts_connections_from: "接受连接",
  enabled_directions: "允许方向",
  crafting_tags: "合成标签",
  table_name: "工作台名称",
  particle_count: "粒子数量",
  texture: "贴图",
  tint_method: "着色方式",
  geometry: "模型",
  material_instances: "材质实例",
  minimum_fall_distance: "最小坠落距离（格）",
  up: "上表面",
  down: "下表面",
  detection_rules: "液体检测规则",
  movement_type: "移动方式",
  sticky: "黏附方式",
  conditions: "条件列表",
  precipitation_behavior: "降水行为",
  redstone_conductor: "传导红石信号",
  allows_wire_to_step_down: "允许红石线向下连接",
  min_power: "最低信号强度",
  propagates_power: "传递信号",
  connected_faces: "连接面",
  strongly_powered_face: "强充能面",
  transform_relative: "跟随方块旋转",
  shape: "形状",
  interval_range: "间隔范围（刻）",
  looping: "循环",
  rotation: "旋转角度",
  scale: "缩放",
  translation: "平移",
  rotation_pivot: "旋转中心",
  scale_pivot: "缩放中心",
  priority: "优先级",
  control_flags: "控制标志",
  speed_multiplier: "速度倍率",
  value: "数值",
  max: "上限",
  min: "下限",
  duration: "持续时间",
  time: "时间",
  interval: "间隔",
  cooldown: "冷却时间",
  cooldown_time: "冷却时间",
  radius: "半径",
  distance: "距离",
  probability: "概率",
  damage: "伤害",
  event: "事件名",
  target: "目标",
  filters: "过滤条件",
  triggers: "触发条件",
  entity_types: "目标实体",
  items: "物品列表",
  look_distance: "观察距离",
  look_time: "观察时间",
  look_at_target: "看向目标",
  start_distance: "开始距离",
  stop_distance: "停止距离",
  max_distance: "最远距离",
  must_see: "需要视线",
  must_reach: "需要可到达",
  track_target: "跟踪目标",
  within_radius: "搜索半径",
  search_range: "搜索范围",
  search_height: "搜索高度",
  can_swim: "允许游泳",
  can_walk: "允许步行",
  can_jump: "允许跳跃",
  can_float: "允许漂浮",
  can_open_doors: "允许开门",
  can_break_doors: "允许破门",
  can_pass_doors: "允许穿门",
  avoid_water: "避开水",
  avoid_sun: "避开阳光",
  avoid_damage_blocks: "避开伤害方块",
  max_turn: "最大转角",
  jump_power: "跳跃力度",
  attack_radius: "攻击半径",
  attack_interval: "攻击间隔",
  reach_multiplier: "攻击距离倍率",
  power: "强度",
  breaks_blocks: "破坏方块",
  causes_fire: "引发火焰",
  fuse_length: "引信时间",
  inventory_size: "物品栏格数",
  container_type: "容器类型",
  slots: "槽位",
  table: "表路径",
  seat_count: "座位数",
  seats: "座位",
  family_types: "实体家族",
  breed_items: "繁殖物品",
  tame_items: "驯服物品",
  tame_event: "驯服事件",
  feed_items: "喂食物品",
  grow_up: "成年事件",
  on_death: "死亡时",
  time_down_event: "倒计时结束事件",
  random_time_choices: "随机时间选项",
  randomInterval: "随机间隔",
  breeds_with: "配偶类型",
  offspring_pairs: "配偶与后代",
  presets: "预设列表",
  require_tame: "需要驯服",
  allow_name_tag_renaming: "允许用命名牌改名",
  always_show: "始终显示名称",
  xz_dist: "水平距离",
  y_dist: "垂直距离",
  inside_range: "进入距离",
  outside_range: "离开距离",
};

export function JsonField({
  label,
  value,
  change,
}: {
  label: string;
  value: unknown;
  change: (next: unknown) => void;
}) {
  const [error, setError] = useState("");
  const source = JSON.stringify(value, null, 2);
  return (
    <Field label={label + " · JSON"}>
      <textarea
        className="control w-full font-mono text-xs"
        rows={Math.min(12, source.split("\n").length)}
        key={source}
        defaultValue={source}
        spellCheck={false}
        aria-invalid={!!error}
        onBlur={(e) => {
          let next: unknown;
          try {
            next = JSON.parse(e.target.value);
          } catch {
            setError("JSON 格式有误，尚未保存修改。");
            return;
          }
          setError("");
          if (JSON.stringify(next) !== JSON.stringify(value)) change(next);
        }}
      />
      {error && (
        <span role="alert" className="text-xs text-amber-300">
          {error}
        </span>
      )}
    </Field>
  );
}

function Option({
  name,
  label,
  value,
  choices,
  block,
  change,
}: {
  name: string;
  label: string;
  value: unknown;
  choices?: string[];
  block: boolean;
  change: (next: unknown) => void;
}) {
  if (typeof value === "boolean")
    return (
      <label className="flex items-center gap-2 break-all text-sm text-zinc-300">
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
    const limits: Record<string, number> = { power: 15, min_power: 15, particle_count: 255 };
    const max = block ? limits[name] : undefined;
    return (
      <NumberField
        label={label}
        value={value}
        min={block || name === "priority" ? 0 : -Number.MAX_VALUE}
        max={max}
        step={max || name === "priority" ? 1 : "any"}
        onChange={change}
      />
    );
  }
  if (choices && typeof value === "string")
    return (
      <Field label={label}>
        <select className="control w-full" value={value} onChange={(e) => change(e.target.value)}>
          {!choices.includes(value) && <option disabled>{value}</option>}
          {choices.map((choice) => (
            <option key={choice}>{choice}</option>
          ))}
        </select>
      </Field>
    );
  if (
    typeof value === "string" ||
    (Array.isArray(value) && value.length && value.every((s) => typeof s === "string"))
  ) {
    const list = Array.isArray(value);
    const text = list ? value.join(", ") : String(value);
    return (
      <Field label={label + (list ? "（逗号分隔）" : "")}>
        <input
          className="control w-full"
          key={text}
          defaultValue={text}
          spellCheck={false}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
          onBlur={(e) => {
            const next = e.target.value.trim();
            if (next === text) return;
            const parts = next
              .split(/[,，]/)
              .map((s) => s.trim())
              .filter(Boolean);
            if (!next || (list && !parts.length)) e.target.value = text;
            else change(list ? parts : next);
          }}
        />
      </Field>
    );
  }
  if (
    block &&
    Array.isArray(value) &&
    (value.length === 2 || value.length === 3) &&
    value.every((n) => typeof n === "number")
  ) {
    const axes = value.length === 2 ? ["最小", "最大"] : ["X", "Y", "Z"];
    return (
      <fieldset className="min-w-0">
        <legend className="mb-1 text-sm text-zinc-300">{label}</legend>
        <div className="flex gap-2">
          {axes.map((axis, i) => (
            <NumberField
              key={axis}
              label={axis}
              value={value[i]!}
              min={name === "interval_range" ? 1 : -Number.MAX_VALUE}
              step={name === "interval_range" ? 1 : name === "rotation" ? 90 : "any"}
              onChange={(n) => change(value.map((entry, j) => (i === j ? n : entry)))}
            />
          ))}
        </div>
      </fieldset>
    );
  }
  return <JsonField label={label} value={value} change={change} />;
}

export function ComponentOptions({
  id,
  spec,
  value,
  change,
  block = false,
  handled = {},
}: {
  id: string;
  spec: ComponentDefinition;
  value: Row;
  change: (next: Row) => void;
  block?: boolean;
  handled?: object;
}) {
  const fields = { ...spec.initial, ...spec.optional };
  if (id === "minecraft:timer") {
    if ("time" in value) delete fields.random_time_choices;
    if ("random_time_choices" in value) delete fields.time;
  }
  const remaining = Object.keys(fields).filter(
    (k) => !Object.hasOwn(value, k) && !Object.hasOwn(handled, k),
  );
  const active = Object.entries(value).filter(([k]) => !Object.hasOwn(handled, k));
  const name = id.slice("minecraft:".length);
  const page = block
    ? "blockreference/examples/blockcomponents/minecraftblock_" + name
    : "entityreference/examples/" +
      (spec.page ??
        (name.startsWith("behavior.")
          ? "entitygoals/minecraftbehavior_" + name.slice(9)
          : name.startsWith("on_")
            ? "entitytriggers/minecrafttrigger_" + name
            : "entitycomponents/minecraftcomponent_" + name));
  const title = (key: string) => (labels[key] ? labels[key] + " · " + key : key);
  return (
    <div className="space-y-3">
      {spec.note && <p className="text-xs text-zinc-400">{spec.note}</p>}
      {active.map(([key, current]) => (
        <div key={key} className="flex items-start gap-2">
          <div className="min-w-0 flex-1 break-all">
            <Option
              name={key}
              label={title(key)}
              value={current}
              block={block}
              choices={spec.choices?.[key]}
              change={(v) => change({ ...value, [key]: v })}
            />
          </div>
          {((spec.optional && Object.hasOwn(spec.optional, key)) ||
            (id === "minecraft:timer" && key === "time")) && (
            <button
              type="button"
              className="action px-2"
              aria-label={"移除字段 " + key}
              onClick={() => {
                const next = { ...value };
                delete next[key];
                change(next);
              }}
            >
              <X size={14} />
            </button>
          )}
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-2">
        {remaining.length > 0 ? (
          <select
            className="control min-w-0 flex-1"
            aria-label={"添加字段 " + id}
            value=""
            onChange={(e) => {
              const key = e.target.value;
              change({ ...value, [key]: fields[key] });
            }}
          >
            <option value="" disabled>
              ＋ 添加字段
            </option>
            {remaining.map((k) => (
              <option key={k} value={k}>
                {title(k)}
              </option>
            ))}
          </select>
        ) : (
          !Object.keys(value).length && <span className="chip">已启用</span>
        )}
        <a
          className="text-xs text-emerald-300 hover:underline"
          target="_blank"
          rel="noreferrer"
          href={
            "https://learn.microsoft.com/en-us/minecraft/creator/reference/content/" +
            page +
            "?view=minecraft-bedrock-stable"
          }
        >
          微软文档 ↗
        </a>
      </div>
    </div>
  );
}
