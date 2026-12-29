export const events = {
  join: "玩家进入世界", death: "玩家死亡", use: "使用物品", hit: "玩家近战命中",
  kill: "玩家击杀实体", place: "放置方块", destroy: "破坏方块", timer: "定时执行",
};
export const targets = {
  join: "", death: "", use: "itemStack.typeId", hit: "hitEntity.typeId",
  kill: "deadEntity.typeId", place: "block.typeId", destroy: "brokenBlockPermutation.type.id", timer: "",
};
export const actions = {
  message: "发送给玩家", broadcast: "全服广播", give: "给予物品", particle: "播放粒子",
  bar: "快捷栏提示", tag: "添加玩家标签", form: "打开按钮表单",
};
export type Trigger = keyof typeof events;
export type Action = keyof typeof actions;
export interface Step {
  kind: Action;
  value: string;
  count: number;
}
export interface Rule {
  alias: string;
  event: Trigger;
  target: string;
  chance: number;
  tag: string;
  ticks: number;
  steps: Step[];
}
export function step(kind: Action): Step {
  const values = {
    message: "欢迎来到世界！", broadcast: "活动开始了！", give: "minecraft:diamond",
    particle: "minecraft:basic_flame_particle", bar: "任务完成", tag: "rewarded", form: "活动说明",
  };
  return { kind, value: values[kind], count: 1 };
}

export function newRule(source: string): Rule {
  let index = 1;
  while (source.includes("studio" + index)) index++;
  return { alias: "studio" + index, event: "join", target: "", tag: "", chance: 100,
    ticks: 20, steps: [step("message")] };
}

export function validateRule(rule: Rule, ui: boolean) {
  const id = /^[a-z0-9_.-]+:[a-z0-9_./-]+$/;
  if (targets[rule.event] && rule.target && !id.test(rule.target)) return "请填写带命名空间的目标 ID。";
  if (rule.event === "timer" && (!Number.isSafeInteger(rule.ticks) || rule.ticks < 1)) return "间隔应为正整数。";
  if (!(rule.chance > 0 && rule.chance <= 100)) return "概率应大于 0 且不超过 100%。";
  for (const item of rule.steps) {
    if (!item.value.trim()) return "请填写「" + actions[item.kind] + "」的内容。";
    if (item.kind === "give" && (!id.test(item.value) || !Number.isSafeInteger(item.count) ||
      item.count < 1 || item.count > 32767)) return "请检查物品 ID，数量应为 1～32767 的整数。";
    if (item.kind === "particle" && !id.test(item.value)) return "请填写带命名空间的粒子 ID。";
    if (item.kind === "form" && !ui) return "请先在脚本工作区启用表单模块 @minecraft/server-ui。";
    if (rule.event === "death" && !["message", "broadcast"].includes(item.kind))
      return "死亡时仅支持消息和广播，请调整动作。";
  }
}

const quote = (v: unknown) => JSON.stringify(v).replaceAll("\u2028", "\\u2028").replaceAll("\u2029", "\\u2029");
export function renderRule(rule: Rule) {
  const { event, chance, tag, alias: api, steps } = rule;
  const lines = ["// @studio-rule " + quote(rule), 'import * as ' + api + ' from "@minecraft/server";'];
  if (steps.some((s) => s.kind === "form"))
    lines.push('import { ActionFormData as ' + api + 'Form } from "@minecraft/server-ui";');
  const triggers = {
    join: "playerSpawn.subscribe(({ player, initialSpawn }) => {",
    death: "entityDie.subscribe(({ deadEntity: player }) => {",
    use: "itemUse.subscribe(({ source: player, itemStack }) => {",
    hit: "entityHitEntity.subscribe(({ damagingEntity: player, hitEntity }) => {",
    kill: "entityDie.subscribe(({ damageSource, deadEntity }) => {",
    place: "playerPlaceBlock.subscribe(({ player, block }) => {",
    destroy: "playerBreakBlock.subscribe(({ player, brokenBlockPermutation }) => {",
    timer: "",
  };
  const timer = event === "timer";
  if (timer) lines.push(api + ".system.runInterval(() => {", "  for (const player of " + api + ".world.getAllPlayers()) {");
  else lines.push(api + ".world.afterEvents." + triggers[event]);
  const put = (text: string) => lines.push((timer ? "    " : "  ") + text);
  if (event === "join") put("if (!initialSpawn) return;");
  if (event === "kill") put("const player = damageSource.damagingEntity;");
  if (event === "hit" || event === "kill" || event === "death")
    put("if (!(player instanceof " + api + ".Player)) return;");
  if (targets[event] && rule.target) put("if (" + targets[event] + " !== " + quote(rule.target) + ") return;");
  const skip = timer ? "continue;" : "return;";
  if (tag) put("if (!player.hasTag(" + quote(tag) + ")) " + skip);
  if (chance < 100) put("if (Math.random() >= " + Number(chance) + " / 100) " + skip);
  for (const item of steps) {
    const value = quote(item.value);
    const code = {
      message: "player.sendMessage(" + value + ");",
      broadcast: api + ".world.sendMessage(" + value + ");",
      tag: "player.addTag(" + value + ");",
      give: "player.runCommand(" + quote("give @s " + item.value + " " + item.count) + ");",
      bar: "player.onScreenDisplay.setActionBar(" + value + ");",
      particle: "player.dimension.spawnParticle(" + value + ", player.location);",
      form: "new " + api + 'Form().title("提示").body(' + value + ').button("确定").show(player).catch(console.warn);',
    };
    put(code[item.kind]);
  }
  if (timer) lines.push("  }", "}, " + Number(rule.ticks) + ");");
  else lines.push("});");
  lines.push("// @studio-end");
  return lines.join("\n");
}

export function readRules(source: string) {
  const rules: { rule: Rule; source: string; index: number; changed: boolean }[] = [];
  for (const match of source.matchAll(/^\/\/ @studio-rule (.+)\r?\n[^]*?^\/\/ @studio-end(?=\r?$)/gm)) {
    try {
      const rule: Rule = JSON.parse(match[1]!);
      if (!/^studio\d+$/.test(rule.alias) || !Object.hasOwn(events, rule.event) ||
          !Array.isArray(rule.steps) || !rule.steps.length ||
          !rule.steps.every((s) => Object.hasOwn(actions, s.kind) && typeof s.value === "string")) continue;
      rules.push({ rule, source: match[0], index: match.index,
        changed: match[0].replaceAll("\r\n", "\n") !== renderRule(rule) });
    } catch {
      // Leave incomplete or manually edited metadata untouched.
    }
  }
  return rules;
}
