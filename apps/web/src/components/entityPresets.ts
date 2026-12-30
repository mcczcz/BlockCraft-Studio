import { VirtualFileSystem, projectFormatVersion, type VfsSnapshot } from "@mc-studio/bedrock";
import type { Row } from "./blockLoot.js";
import { newEntityFile } from "./entity.js";
import { modelFiles, saveModel, starterTexture, template } from "./entityModel.js";
import { catalog, saveAnimation, templateClip } from "./entityAnimation.js";
import { newTier } from "./trade.js";
import { saveMachine, bossStates } from "./entityMachine.js";

export const presets = {
  blank: ["基础实体", "保留基础属性，自行添加行为。", 20, 0.25, 0],
  animal: ["被动动物", "小麦引诱与繁殖，受惊逃跑，幼体自动长大。", 12, 0.22, 0],
  hostile: ["近战怪物", "主动寻找并近战攻击玩家。", 24, 0.28, 4],
  pet: ["驯服宠物", "使用骨头驯服，跟随主人或原地坐下。", 16, 0.3, 0],
  ranged: ["远程怪物", "保持距离并向玩家发射箭矢。", 20, 0.25, 0],
  flying: ["飞行生物", "关闭重力，空中寻路和随机飞行。", 10, 0.2, 0],
  water: ["水生生物", "水下呼吸、游泳寻路与随机游动。", 8, 0.15, 0],
  trader: ["商人 NPC", "生成独立的示例交易表，交易时注视玩家。", 20, 0.24, 0],
  boss: ["阶段首领", "首领血条，半血后进入狂暴状态，提升速度和伤害。", 150, 0.25, 8],
} as const;
export type Preset = keyof typeof presets;

export function createMob(snapshot: VfsSnapshot, id: string, path: string, kind: Preset,
  hp: number, speed: number, damage: number, appearance: boolean) {
  const vfs = VirtualFileSystem.fromSnapshot(snapshot);
  const version = projectFormatVersion(snapshot);
  const [major = 1, minor = 0, patch = 0] = version.split(".").map(Number);
  const newer = (level: number) => major > 1 || minor > 26 || (minor === 26 && patch >= level);
  const initial = newEntityFile("entities", id, version)["minecraft:entity"]!;
  const c: Row = { ...initial.components, "minecraft:health": { value: hp, max: hp },
    "minecraft:movement": { value: speed } };
  const body: Row = { ...initial, components: c };
  const monster = kind === "hostile" || kind === "ranged" || kind === "boss";
  const groups: Row = {};
  const events: Row = {};
  const ai = (name: string, priority: number, data: Row = {}) => {
    c["minecraft:behavior." + name] = { priority, ...data };
  };
  if (kind !== "blank") {
    c["minecraft:type_family"] = { family: [monster ? "monster" : kind === "trader" ? "villager" : "animal", "mob"] };
    c["minecraft:collision_box"] = { width: 0.75, height: 1.1 };
    c["minecraft:pushable"] = { is_pushable: true, is_pushable_by_piston: true };
    ai("random_look_around", 9);
    if (kind === "flying") {
      c["minecraft:physics"] = { has_gravity: false };
      c["minecraft:can_fly"] = {};
      c["minecraft:flying_speed"] = { value: speed };
      c["minecraft:movement.fly"] = {};
      c["minecraft:navigation.fly"] = { can_path_from_air: true, can_path_over_water: true };
      ai("random_fly", 5, { speed_multiplier: 1, xz_dist: 12, y_dist: 6 });
    } else if (kind === "water") {
      c["minecraft:breathable"] = { breathes_air: false, breathes_water: true, total_supply: 15 };
      c["minecraft:underwater_movement"] = { value: speed };
      c["minecraft:movement.sway"] = {};
      c["minecraft:navigation.swim"] = { can_swim: true, can_walk: false, can_path_over_water: true };
      ai("random_swim", 5, { speed_multiplier: 1, xz_dist: 10, y_dist: 4 });
    } else {
      c["minecraft:movement.basic"] = {};
      c["minecraft:jump.static"] = {};
      c["minecraft:navigation.walk"] = { can_swim: true };
      ai("float", 0);
      ai("random_stroll", 7, { speed_multiplier: 1 });
      ai("look_at_player", 8, { look_distance: 6, probability: 0.04 });
    }
  }
  if (monster) {
    ai("nearest_attackable_target", 2, {
      must_see: true, reselect_targets: true,
      entity_types: [{ filters: { test: "is_family", subject: "other", value: "player" }, max_dist: 24 }],
    });
    ai("hurt_by_target", 1);
    if (kind === "ranged") {
      c["minecraft:shooter"] = { def: "minecraft:arrow" };
      ai("ranged_attack", 3, newer(50)
        ? { attack_interval: { min: 1.5, max: 3 }, attack_range: { min: 0, max: 16 } }
        : { attack_interval_min: 1.5, attack_interval_max: 3, attack_radius: 16 });
    } else {
      c["minecraft:attack"] = { damage };
      ai("melee_attack", 3, { speed_multiplier: 1.15, track_target: true });
    }
  }
  if (kind === "boss") {
    c["minecraft:boss"] = { name: id, hud_range: 55, should_darken_sky: true };
    groups["studio:rage"] = { "minecraft:movement": { value: speed * 1.5 },
      "minecraft:attack": { damage: Math.ceil(damage * 1.5) } };
  }
  if (kind === "animal") {
    ai("panic", 1, { speed_multiplier: 1.4 });
    ai("tempt", 3, { speed_multiplier: 1.2, items: ["minecraft:wheat"] });
    groups["studio:adult"] = {
      "minecraft:breedable": { require_tame: false, breed_items: ["minecraft:wheat"],
        breeds_with: newer(10) ? { [id]: {} } :
          [{ mate_type: id, baby_type: id, breed_event: { event: "minecraft:entity_born", target: "baby" } }] },
      "minecraft:behavior.breed": { priority: 2, speed_multiplier: 1 },
    };
    groups["studio:baby"] = {
      "minecraft:is_baby": {}, "minecraft:scale": { value: 0.5 },
      "minecraft:ageable": { duration: 1200, feed_items: ["minecraft:wheat"], grow_up: { event: "studio:grow", target: "self" } },
      "minecraft:behavior.follow_parent": { priority: 4, speed_multiplier: 1.1 },
    };
    events["minecraft:entity_spawned"] = { add: { component_groups: ["studio:adult"] } };
    events["minecraft:entity_born"] = { remove: { component_groups: ["studio:adult"] }, add: { component_groups: ["studio:baby"] } };
    events["studio:grow"] = { remove: { component_groups: ["studio:baby"] }, add: { component_groups: ["studio:adult"] } };
  }
  if (kind === "pet") {
    groups["studio:wild"] = { "minecraft:tameable": { probability: 0.33, tame_items: ["minecraft:bone"],
      tame_event: { event: "studio:tame", target: "self" } } };
    groups["studio:tamed"] = { "minecraft:is_tamed": {}, "minecraft:sittable": {},
      "minecraft:behavior.stay_while_sitting": { priority: 1 },
      "minecraft:behavior.follow_owner": { priority: 2, start_distance: 6, stop_distance: 2, speed_multiplier: 1.2 } };
    events["minecraft:entity_spawned"] = { add: { component_groups: ["studio:wild"] } };
    events["studio:tame"] = { remove: { component_groups: ["studio:wild"] }, add: { component_groups: ["studio:tamed"] } };
  }
  if (kind === "trader") {
    const table = "trading/" + id.replace(":", "_") + "_trades.json";
    if (vfs.has("BP/" + table)) throw new Error("交易表已存在：" + table);
    vfs.writeJson("BP/" + table, { tiers: [newTier()] });
    c["minecraft:trade_table"] = { table, display_name: id };
    ai("trade_with_player", 1);
    ai("look_at_trading_player", 2);
  }
  if (Object.keys(groups).length) body.component_groups = groups;
  if (Object.keys(events).length) body.events = events;
  vfs.writeJson(path, { format_version: version, "minecraft:entity": body });
  let next = vfs.toSnapshot();
  if (appearance) {
    const files = modelFiles(next, id);
    if (files.client) throw new Error("已有同 ID 的客户端实体，请取消创建示例外观以保留原绑定。");
    const geo = template(files.nextId, true);
    next = saveModel(files, { geo, version: "1.12.0", texture: starterTexture() });
    const actions = kind === "flying" || kind === "water" ? ["nod", "float"] as const : ["nod", "walk"] as const;
    for (const action of actions) {
      const files = modelFiles(next, id);
      next = saveAnimation(files, { alias: action === "nod" ? "idle" : action,
        clip: templateClip(action, geo.bones, "head"), trigger: action === "nod" ? "idle" : "moving" }, catalog(files));
    }
  }
  if (kind === "boss") next = saveMachine(next, path, bossStates());
  return next;
}
