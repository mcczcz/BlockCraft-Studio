import type { ValidationIssue, ValidationSeverity } from "../types.js";
import {
  getItemComponentSpec,
  ITEM_COMPONENT_CATALOG,
  hoverColors,
  particles,
  type ComponentFieldSpec,
} from "./itemCatalog.js";

type Data = Record<string, unknown>;
const object = (v: unknown): v is Data => !!v && typeof v === "object" && !Array.isArray(v);
const escapeKey = (key: string) => key.replace(/~/g, "~0").replace(/\//g, "~1");
const componentIds = ITEM_COMPONENT_CATALOG.map((s) => s.id);
const required: Record<string, string[]> = {
  "minecraft:block_placer": ["block"],
  "minecraft:compostable": ["composting_chance"],
  "minecraft:cooldown": ["category", "duration"],
  "minecraft:damage_absorption": ["absorbable_causes"],
  "minecraft:durability": ["max_durability"],
  "minecraft:durability_sensor": ["durability_thresholds"],
  "minecraft:enchantable": ["slot", "value"],
  "minecraft:projectile": ["projectile_entity"],
  "minecraft:seed": ["crop_result"],
  "minecraft:wearable": ["slot"],
};
const dependencies: Record<string, string[]> = {
  "minecraft:bundle_interaction": ["storage_item"],
  "minecraft:storage_weight_limit": ["storage_item"],
  "minecraft:damage_absorption": ["durability", "wearable"],
  "minecraft:durability_sensor": ["durability"],
  "minecraft:repairable": ["durability"],
  "minecraft:kinetic_weapon": ["use_modifiers"],
  "minecraft:food": ["use_modifiers"],
  "minecraft:shooter": ["use_modifiers"],
  "minecraft:throwable": ["projectile"],
};

// Only suggest close spellings. Component names and field keys are short.
function suggestion(input: string, choices: string[]) {
  const key = input.toLowerCase();
  let best = "",
    distance = key.length > 6 ? 3 : 2;
  for (const choice of choices) {
    if (Math.abs(key.length - choice.length) >= distance) continue;
    const row = Array.from({ length: choice.length + 1 }, (_, i) => i);
    for (let i = 0; i < key.length; i++) {
      let previous = i;
      row[0] = i + 1;
      for (let j = 1; j <= choice.length; j++) {
        const old = row[j]!;
        row[j] = Math.min(old + 1, row[j - 1]! + 1, previous + Number(key[i] !== choice[j - 1]));
        previous = old;
      }
    }
    if (row[choice.length]! < distance) {
      best = choice;
      distance = row[choice.length]!;
    }
  }
  return best ? "建议检查是否应为 " + best + "。" : "请检查拼写。";
}

export function checkItemComponents(path: string, components: Data, issues: ValidationIssue[], format: string) {
  // The catalogue describes the 1.26 family. Other formats can use different field
  // names and representations, e.g. string saturation levels in vanilla 1.10 food.
  const modern = /^1\.26(?:\.\d+)?$/.test(format);
  const durability = components["minecraft:durability"];
  const maxDurability = object(durability) ? durability.max_durability : undefined;
  for (const [id, value] of Object.entries(components)) {
    const spec = getItemComponentSpec(id);
    const base = "/minecraft:item/components/" + escapeKey(id);
    function report(at: string, reason: string, severity: ValidationSeverity = "error") {
      issues.push({
        path,
        pointer: base + at,
        code: "ITEM_COMPONENT",
        severity,
        message:
          (spec?.label ?? id) +
          (at ? " · " + at.slice(1).split("/").join(" / ") : "") +
          "，" +
          reason,
      });
    }
    if (!modern) {
      if (id === "minecraft:max_stack_size") {
        const wrapped = object(value);
        number(wrapped ? value.value : value, wrapped ? "/value" : "", true, 1, 64);
      }
      if (id === "minecraft:durability" && object(value) && "max_durability" in value)
        number(value.max_durability, "/max_durability", true, 1);
      if (id === "minecraft:food" && object(value) && "nutrition" in value)
        number(value.nutrition, "/nutrition", true, 0);
      continue;
    }
    if (!spec) {
      if (id.startsWith("minecraft:") || !id.includes(":")) {
        const full = id.includes(":") ? id : "minecraft:" + id;
        report("", "未识别的内置组件。" + suggestion(full, componentIds), "warning");
      } else if (!/^[a-z0-9_.-]+:[a-z0-9_./-]+$/i.test(id))
        report("", "组件 ID 应使用 命名空间:名称 的格式。");
      continue;
    }
    for (const dep of dependencies[id] ?? []) {
      const target = "minecraft:" + dep;
      if (!(target in components))
        report(
          "",
          "请同时添加「" + getItemComponentSpec(target)?.label + "」(" + target + ")。",
          "warning",
        );
    }

    function keys(data: Data, at: string, allowed: string[], mandatory: string[] = []) {
      for (const key of mandatory)
        if (!Object.hasOwn(data, key)) report(at, "缺少必填字段 " + key + "。");
      for (const key of Object.keys(data)) {
        if (allowed.includes(key)) continue;
        const reason =
          id === "minecraft:throwable" && key === "launch_power"
            ? "旧字段请改为 launch_power_scale。"
            : "未识别的字段。" + suggestion(key, allowed);
        report(at + "/" + escapeKey(key), reason, "warning");
      }
    }
    function number(v: unknown, at: string, integer = false, min?: number, max?: number) {
      const type = integer ? "整数" : "数字";
      if (typeof v !== "number" || !Number.isFinite(v) || (integer && !Number.isInteger(v)))
        report(at, "请填写" + type + "，数值不要加引号。");
      else if ((min !== undefined && v < min) || (max !== undefined && v > max)) {
        const range = min === undefined ? "不超过 " + max : min + " 到 " + max;
        report(at, "请填写" + (max === undefined ? "不小于 " + min : range) + " 的" + type + "。");
      }
    }
    function string(v: unknown, at: string): v is string {
      if (typeof v === "string" && v.trim()) return true;
      report(at, "请填写非空文本。");
      return false;
    }
    function bool(v: unknown, at: string) {
      if (typeof v !== "boolean") report(at, "请填写 true 或 false，不要加引号。");
    }
    function identifier(v: unknown, at: string, entity = false) {
      if (!string(v, at)) return;
      const pattern = entity
        ? /^(?:[\w.-]+:)?[\w.-]+(?:<(?:[\w.-]+:)?[\w.-]*>)?$/
        : /^(?:[\w.-]+:)?[\w./-]+$/;
      if (!pattern.test(v))
        report(at, "请检查标识符，示例 minecraft:" + (entity ? "arrow" : "stone") + "。");
    }
    function descriptor(v: unknown, at: string, block = false) {
      if (!object(v)) return identifier(v, at);
      if (!("name" in v || "tags" in v || (!block && "item" in v)))
        report(at, "请指定 " + (block ? "方块" : "物品") + " ID 或 tags 表达式。");
      keys(v, at, block ? ["name", "tags", "states"] : ["name", "item", "tags"]);
      if ("name" in v) identifier(v.name, at + "/name");
      if ("item" in v && !block) identifier(v.item, at + "/item");
      if ("tags" in v) string(v.tags, at + "/tags");
      if (block && "states" in v) {
        if (!object(v.states)) report(at + "/states", "方块状态应为对象。");
        else
          for (const [name, state] of Object.entries(v.states))
            if (typeof state !== "string" && typeof state !== "boolean" && !Number.isInteger(state))
              report(at + "/states/" + escapeKey(name), "方块状态应为整数、文本或布尔值。");
      }
    }
    function list(
      v: unknown,
      at: string,
      visit: (entry: unknown, loc: string) => void,
      nonempty = false,
    ) {
      if (!Array.isArray(v)) return report(at, "请填写数组，用 [ ] 包住各项。");
      if (nonempty && !v.length) report(at, "请至少添加一项。");
      v.forEach((entry, i) => visit(entry, at + "/" + i));
    }
    function rule(key: string, row: unknown, at: string) {
      switch (key) {
        case "tags":
          if (string(row, at) && !/^[\w.-]+:[\w./-]+$/.test(row))
            report(at, "建议使用带命名空间的物品标签，例如 minecraft:is_sword。", "warning");
          return;
        case "absorbable_causes":
          string(row, at);
          return;
        case "allowed_items":
        case "banned_items":
          return descriptor(row, at);
        case "plant_at":
          return identifier(row, at);
        case "use_on":
        case "dispense_on":
          return descriptor(row, at, true);
        case "repair_items":
          if (Array.isArray(row)) return list(row, at, descriptor, true);
      }
      if (!object(row)) return report(at, "每一项应为对象。");
      switch (key) {
        case "ammunition": {
          const flags = ["use_in_creative", "search_inventory", "use_offhand"];
          keys(row, at, ["item", ...flags], ["item"]);
          if ("item" in row) descriptor(row.item, at + "/item");
          for (const flag of flags) if (flag in row) bool(row[flag], at + "/" + flag);
          break;
        }
        case "destroy_speeds":
          keys(row, at, ["block", "speed"], ["block", "speed"]);
          if ("block" in row) descriptor(row.block, at + "/block", true);
          if ("speed" in row) number(row.speed, at + "/speed", true, 0);
          break;
        case "repair_items":
          keys(row, at, ["items", "repair_amount"], ["items"]);
          if ("items" in row) list(row.items, at + "/items", descriptor, true);
          if ("repair_amount" in row) {
            if (typeof row.repair_amount === "string")
              string(row.repair_amount, at + "/repair_amount");
            else number(row.repair_amount, at + "/repair_amount", false, 0);
          }
          break;
        case "durability_thresholds":
          keys(row, at, ["durability", "particle_type", "sound_event"]);
          if ("durability" in row) {
            number(row.durability, at + "/durability", true, 0);
            if (
              typeof row.durability === "number" &&
              typeof maxDurability === "number" &&
              row.durability > maxDurability
            )
              report(
                at + "/durability",
                "阈值超过了物品最大耐久 " + maxDurability + "。",
                "warning",
              );
          }
          if ("sound_event" in row) string(row.sound_event, at + "/sound_event");
          if (
            "particle_type" in row &&
            (typeof row.particle_type !== "string" || !particles.includes(row.particle_type))
          )
            report(at + "/particle_type", "请从耐久感应的粒子列表中选择有效粒子。");
          if (!row.sound_event && (!row.particle_type || row.particle_type === "none"))
            report(at, "请添加粒子或音效，否则阈值没有可见效果。", "warning");
      }
    }
    function field(f: ComponentFieldSpec, v: unknown, at: string) {
      switch (f.type) {
        case "integer":
        case "number":
          return number(v, at, f.type === "integer", f.min, f.max);
        case "boolean":
          return bool(v, at);
        case "interaction":
          if (typeof v !== "boolean") string(v, at);
          return;
        case "enum": {
          const options = f.options!.map((o) => o.value);
          if (typeof v !== "string" || !options.includes(v))
            report(at, "可选值为 " + options.join("、") + "。");
          return;
        }
        case "textColor":
          if (string(v, at) && !Object.hasOwn(hoverColors, v))
            report(at, "未识别的文字颜色，请检查颜色名，例如 gold。", "warning");
          return;
        case "string":
          string(v, at);
          return;
        case "item":
          return descriptor(v, at);
        case "entity":
        case "block":
          return identifier(v, at, f.type === "entity");
        case "color":
          if (Array.isArray(v) && v.length === 3)
            v.forEach((n, i) => number(n, at + "/" + i, true, 0, 255));
          else if (typeof v !== "string" || !/^#[\da-f]{6}$/i.test(v))
            report(at, "请使用 #RRGGBB 或三个 0 到 255 的整数，例如 [255, 128, 0]。");
          return;
        case "range": {
          if (!object(v)) return report(at, "范围应为包含 min、max 的对象。");
          keys(v, at, ["min", "max"], ["min", "max"]);
          const chance = f.key === "damage_chance";
          for (const k of ["min", "max"])
            if (k in v) number(v[k], at + "/" + k, chance, 0, chance ? 100 : undefined);
          if (typeof v.min === "number" && typeof v.max === "number" && v.min > v.max)
            report(at + "/max", "最大值不能小于最小值。");
          return;
        }
        case "conditions":
          if (!object(v)) return report(at, "触发条件应为对象。");
          keys(v, at, ["max_duration", "min_speed", "min_relative_speed"]);
          if ("max_duration" in v)
            number(v.max_duration, at + "/max_duration", true, -32768, 32767);
          for (const k of ["min_speed", "min_relative_speed"])
            if (k in v) number(v[k], at + "/" + k, false, 0);
          return;
        case "rules":
          return list(
            v,
            at,
            (row, loc) => rule(f.key, row, loc),
            ["absorbable_causes", "durability_thresholds"].includes(f.key),
          );
        case "icons":
          if (!object(v)) {
            string(v, at);
            return;
          }
          keys(v, at, ["textures"], ["textures"]);
          if (!("textures" in v)) return;
          if (!object(v.textures))
            return report(at + "/textures", '图标应为键值对象，例如 {"default":"ruby"}。');
          if (!("default" in v.textures)) report(at + "/textures", "缺少默认图标 default。");
          for (const [slot, key] of Object.entries(v.textures))
            string(key, at + "/textures/" + escapeKey(slot));
      }
    }
    if (spec.valueMode === "primitive") {
      const f = spec.fields[0]!;
      if (object(value) && f.type !== "icons" && f.type !== "interaction") {
        keys(value, "", ["value"]);
        if ("value" in value) field(f, value.value, "/value");
        else if (!Object.keys(value).length)
          report("", "未设置 value，游戏将使用默认值。", "warning");
      } else field(f, value, "");
      continue;
    }
    if (id === "minecraft:fuel" && typeof value === "number") {
      field(spec.fields[0]!, value, "");
      continue;
    }
    if (!object(value)) {
      report("", "需要对象，例如 " + JSON.stringify(spec.defaultValue) + "。");
      continue;
    }
    if (id === "minecraft:entity_placer" && !("entity" in value))
      report("", "请填写要生成的实体 entity。", "warning");
    if (
      id === "minecraft:shooter" &&
      (!("ammunition" in value) || (Array.isArray(value.ammunition) && !value.ammunition.length))
    )
      report("", "请至少配置一种弹药。", "warning");
    if (
      id === "minecraft:kinetic_weapon" &&
      !["damage_conditions", "knockback_conditions", "dismount_conditions"].some((k) => k in value)
    )
      report("", "请至少启用伤害、击退或击落骑手中的一种效果。", "warning");
    keys(
      value,
      "",
      spec.fields.map((f) => f.key),
      required[id],
    );
    for (const f of spec.fields)
      if (Object.hasOwn(value, f.key)) field(f, value[f.key], "/" + f.key);
    if (
      id === "minecraft:throwable" &&
      typeof value.min_draw_duration === "number" &&
      typeof value.max_draw_duration === "number" &&
      value.min_draw_duration > value.max_draw_duration
    )
      report("/max_draw_duration", "最长蓄力时间不能小于最短蓄力时间。");
    if (
      id === "minecraft:storage_item" &&
      Array.isArray(value.allowed_items) &&
      Array.isArray(value.banned_items)
    ) {
      const banned = new Set(value.banned_items);
      value.allowed_items.forEach((item, i) => {
        if (typeof item === "string" && banned.has(item))
          report("/allowed_items/" + i, item + " 同时出现在允许和禁止列表中。", "warning");
      });
    }
    if (id === "minecraft:damage_absorption") {
      const wearable = components["minecraft:wearable"];
      if (
        object(wearable) &&
        typeof wearable.slot === "string" &&
        wearable.slot.startsWith("slot.weapon.")
      )
        report("", "需要穿戴在护甲槽，当前选择了手持槽。", "warning");
    }
    if (id === "minecraft:durability" || id === "minecraft:storage_item") {
      const stack = components["minecraft:max_stack_size"];
      const count = object(stack) ? stack.value : stack;
      if (typeof count === "number" && count > 1)
        report("", "建议将最大堆叠数设为 1，当前为 " + count + "。", "warning");
    }
  }
}
