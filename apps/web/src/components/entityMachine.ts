import { VirtualFileSystem, type VfsSnapshot } from "@mc-studio/bedrock";
import { obj, str, readJson, type Row, isRow } from "./blockLoot.js";
import { modelFiles } from "./entityModel.js";

export type Transition = { to: string; when: string };
export type State = {
  id: string; groups: string[]; transitions: Transition[]; event: string;
  animation: string; particle: string; sound: string;
};
export function state(id: string): State {
  return { id, groups: [], transitions: [], event: "", animation: "", particle: "", sound: "" };
}
export const bossStates = (): State[] => [
  { ...state("normal"), transitions: [{ to: "rage", when: "query.health <= query.max_health * 0.5" }] },
  { ...state("rage"), groups: ["studio:rage"] },
];
const alias = "studio_phases";
const property = "studio:phase";
const eventName = (id: string) => "studio:enter_" + id;
function keys(identifier: string) {
  const stem = identifier.replace(":", ".");
  return { id: "controller.animation." + stem + ".studio_phases",
    bp: "BP/animation_controllers/" + stem + ".studio.json",
    rp: "RP/animation_controllers/" + stem + ".studio.json" };
}
function controller(snapshot: VfsSnapshot, path: string, id: string) {
  return obj(obj(readJson(snapshot, path)?.animation_controllers)[id]);
}
function effect(raw: unknown) {
  return Array.isArray(raw) ? str(obj(raw[0]).effect) : "";
}

export function readMachine(snapshot: VfsSnapshot, body: Row): State[] {
  const desc = obj(body.description);
  const { id, bp, rp } = keys(str(desc.identifier));
  if (obj(desc.animations)[alias] !== id) return [];
  const logic = controller(snapshot, bp, id);
  const visual = obj(controller(snapshot, rp, id + ".visual").states);
  const states = obj(logic.states);
  return Object.keys(states).sort((a, b) => Number(b === logic.initial_state) - Number(a === logic.initial_state))
    .map((name) => {
      const raw = obj(states[name]);
      const event = Array.isArray(raw.on_entry) && raw.on_entry.includes("@s " + eventName(name))
        ? obj(obj(body.events)[eventName(name)]) : {};
      const groups = obj(event.add).component_groups;
      const view = obj(visual[name]);
      return {
        id: name, groups: Array.isArray(groups) ? groups.filter((g): g is string => typeof g === "string") : [],
        event: str(event.trigger) || str(obj(event.trigger).event),
        transitions: Array.isArray(raw.transitions) ? raw.transitions.flatMap((t) =>
          Object.entries(obj(t)).map(([to, expr]) => ({ to, when: str(expr) }))) : [],
        animation: Array.isArray(view.animations) ? str(view.animations[0]) : "",
        particle: effect(view.particle_effects), sound: effect(view.sound_effects),
      };
    });
}

function bind(description: Row, id: string, enabled: boolean) {
  const animations = { ...obj(description.animations) };
  const scripts = obj(description.scripts);
  if ((description.animations !== undefined && !isRow(description.animations)) ||
      (description.scripts !== undefined && !isRow(description.scripts)) ||
      (scripts.animate !== undefined && !Array.isArray(scripts.animate)))
    throw new Error("请先检查实体的 animations 和 scripts.animate。");
  if (alias in animations && animations[alias] !== id) throw new Error("控制器别名 studio_phases 已被占用。");
  const animate: unknown[] = Array.isArray(scripts.animate) ? scripts.animate.filter((a) => a !== alias) : [];
  if (enabled) {
    animations[alias] = id;
    animate.push(alias);
  } else delete animations[alias];
  return { ...description, animations, scripts: { ...scripts, animate } };
}

export function saveMachine(snapshot: VfsSnapshot, path: string, states: State[]): VfsSnapshot {
  const vfs = VirtualFileSystem.fromSnapshot(snapshot);
  const doc = vfs.readJson<Row>(path)!;
  const body = obj(doc["minecraft:entity"]);
  const desc = obj(body.description);
  const identifier = str(desc.identifier);
  const { id, bp, rp } = keys(identifier);
  const previous = readMachine(snapshot, body);
  const savedStates = obj(controller(snapshot, bp, id).states);
  const existing = new Set(previous.filter((s) => {
    const commands = obj(savedStates[s.id]).on_entry;
    return Array.isArray(commands) && commands.includes("@s " + eventName(s.id));
  }).map((s) => eventName(s.id)));
  const events = { ...obj(body.events) };
  const properties = { ...obj(desc.properties) };
  const visual = states.some((s) => s.animation || s.particle || s.sound);
  const files = modelFiles(snapshot, identifier);
  const hadVisual = obj(files.desc.animations)[alias] === id + ".visual";
  if (!states.length || new Set(states.map((s) => s.id)).size !== states.length)
    throw new Error("至少保留一个状态，名称不能重复。");
  if (visual && !files.client) throw new Error("请先绑定客户端模型，再设置动画和特效。");
  if (visual && !hadVisual && property in properties) throw new Error("实体属性 studio:phase 已被占用。");
  if ((visual || hadVisual) && desc.properties !== undefined && !isRow(desc.properties))
    throw new Error("请先检查实体的 properties 格式。");
  if ((vfs.has(bp) && !previous.length) || (visual && vfs.has(rp) && !hadVisual))
    throw new Error("同名控制器文件已存在，请先在项目文件中检查。");
  if (body.events !== undefined && !isRow(body.events)) throw new Error("请检查实体的 events 格式。");
  // A hand-authored sequence cannot be faithfully represented as a single entry action.
  for (const [file, key] of [[bp, id], [rp, id + ".visual"]] as const) {
    if (file === rp && !hadVisual) continue;
    const saved = obj(controller(snapshot, file, key).states);
    for (const [name, raw] of Object.entries(saved)) {
      const row = obj(raw);
      const fields = file === bp ? ["on_entry"] : ["animations", "particle_effects", "sound_effects"];
      const complex = fields.some((field) => {
        const entries = row[field];
        if (entries === undefined) return false;
        if (!Array.isArray(entries) || entries.length > 1) return true;
        if (!entries.length) return false;
        if (field === "on_entry") return entries[0] !== "@s " + eventName(name);
        if (field === "animations") return typeof entries[0] !== "string";
        return !isRow(entries[0]) || Object.keys(entries[0]).some((k) => k !== "effect");
      });
      const edges = row.transitions;
      if (complex || (edges !== undefined && (!Array.isArray(edges) ||
          edges.some((edge) => !isRow(edge) || Object.keys(edge).length !== 1 ||
            typeof Object.values(edge)[0] !== "string"))))
        throw new Error(name + " 包含额外的手写动作或复杂连线，请在控制器文件中编辑。");
    }
  }
  const controlled = [...new Set(states.flatMap((s) => s.groups))];
  const logic: Row = {}, effects: Row = {};
  for (const [index, s] of states.entries()) {
    if (!/^[a-z][a-z0-9_]*$/.test(s.id)) throw new Error("状态名须以小写字母开头，可使用数字和下划线。");
    if (s.groups.some((g) => !isRow(obj(body.component_groups)[g]))) throw new Error(s.id + " 引用了不存在的组件组。");
    if (s.event && (!Object.hasOwn(events, s.event) || s.event.startsWith("studio:enter_")))
      throw new Error("请为 " + s.id + " 选择已有的自定义事件。");
    const key = eventName(s.id);
    if (key in events && !existing.has(key)) throw new Error("事件名已被占用：" + key);
    const remove = controlled.filter((g) => !s.groups.includes(g));
    const event = { ...obj(events[key]) };
    for (const [action, groupIds] of [["add", s.groups], ["remove", remove]] as const) {
      const part = { ...obj(event[action]) };
      if (groupIds.length) part.component_groups = groupIds;
      else delete part.component_groups;
      if (Object.keys(part).length) event[action] = part;
      else delete event[action];
    }
    if (s.event) event.trigger = isRow(event.trigger) ? { ...event.trigger, event: s.event } : s.event;
    else delete event.trigger;
    const assign = { ...obj(event.set_property) };
    if (visual) assign[property] = index;
    else if (hadVisual) delete assign[property];
    if (Object.keys(assign).length) event.set_property = assign;
    else delete event.set_property;
    if (Object.keys(event).length) events[key] = event;
    else delete events[key];
    const transitions = s.transitions.map(({ to, when }) => {
      if (!when.trim() || to === s.id || !states.some((next) => next.id === to))
        throw new Error("请检查 " + s.id + " 的目标状态和条件。");
      return { [to]: when };
    });
    logic[s.id] = {
      ...(events[key] ? { on_entry: ["@s " + key] } : {}),
      ...(transitions.length ? { transitions } : {}),
    };
    if (visual) {
      for (const [slot, value] of [["animations", s.animation], ["particle_effects", s.particle], ["sound_effects", s.sound]] as const)
        if (value && !Object.hasOwn(obj(files.desc[slot]), value)) throw new Error("未绑定的客户端别名：" + value);
      effects[s.id] = {
        ...(s.animation ? { animations: [s.animation] } : {}),
        ...(s.particle ? { particle_effects: [{ effect: s.particle }] } : {}),
        ...(s.sound ? { sound_effects: [{ effect: s.sound }] } : {}),
        ...(states.length > 1 ? { transitions: states.flatMap((other, i) => i === index ? [] :
          [{ [other.id]: "query.property('studio:phase') == " + i }]) } : {}),
      };
    }
  }
  for (const key of existing) {
    if (states.some((s) => eventName(s.id) === key)) continue;
    if (Object.keys(obj(events[key])).some((field) => !["add", "remove", "trigger", "set_property"].includes(field)) ||
        Object.keys(obj(obj(events[key]).set_property)).some((name) => name !== property))
      throw new Error(key + " 还包含手写响应，请先在事件区保留这些内容。");
    delete events[key];
  }
  function write(file: string, name: string, data: Row) {
    const original = vfs.readJson<Row>(file) ?? { format_version: "1.10.0" };
    const controllers = obj(original.animation_controllers);
    const current = obj(controllers[name]);
    const oldStates = obj(current.states);
    for (const [key, value] of Object.entries(data)) {
      const merged = { ...obj(oldStates[key]) };
      for (const field of file === bp ? ["on_entry", "transitions"] :
        ["animations", "particle_effects", "sound_effects", "transitions"]) delete merged[field];
      data[key] = { ...merged, ...obj(value) };
    }
    vfs.writeJson(file, { ...original, animation_controllers: { ...controllers,
      [name]: { ...current, initial_state: states[0]!.id, states: data } } });
  }
  write(bp, id, logic);
  if (visual || hadVisual) {
    if (visual) {
      properties[property] = { type: "int", range: [0, Math.max(1, states.length - 1)], default: 0, client_sync: true };
      write(rp, id + ".visual", effects);
    } else {
      delete properties[property];
      const original = vfs.readJson<Row>(rp);
      const controllers = { ...obj(original?.animation_controllers) };
      delete controllers[id + ".visual"];
      if (Object.keys(controllers).length) vfs.writeJson(rp, { ...original, animation_controllers: controllers });
      else vfs.delete(rp);
    }
    const client = files.client!;
    vfs.writeJson(client.path, { ...client.doc, "minecraft:client_entity": {
      ...obj(client.doc["minecraft:client_entity"]), description: bind(files.desc, id + ".visual", visual),
    } });
  }
  vfs.writeJson(path, { ...doc, "minecraft:entity": {
    ...body, description: { ...bind(desc, id, true), ...(visual || hadVisual ? { properties } : {}) }, events,
  } });
  return vfs.toSnapshot();
}
