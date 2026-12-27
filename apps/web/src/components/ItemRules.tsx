import { useMemo, useState } from "react";
import { ChevronDown, ChevronRight, Plus, Trash2, X } from "lucide-react";
import {
  VirtualFileSystem,
  hoverColors,
  particles,
  listRegisteredItems,
  type ComponentFieldSpec,
} from "@mc-studio/bedrock";
import { ItemSelector } from "./ItemSelector.js";
import { useProjectStore } from "../store/projectStore.js";

const examples = {
  block: {
    stone: "石头",
    cobblestone: "圆石",
    iron_ore: "铁矿石",
    gold_ore: "金矿石",
    coal_ore: "煤矿石",
    diamond_ore: "钻石矿石",
    obsidian: "黑曜石",
    deepslate: "深板岩",
    oak_log: "橡木原木",
    dirt: "泥土",
    sand: "沙子",
    gravel: "沙砾",
    grass_block: "草方块",
    water: "水",
  },
  entity: {
    arrow: "箭",
    snowball: "雪球",
    egg: "鸡蛋",
    ender_pearl: "末影珍珠",
    pig: "猪",
    cow: "牛",
    sheep: "羊",
    zombie: "僵尸",
  },
  item: {
    bowl: "碗",
    glass_bottle: "玻璃瓶",
    iron_ingot: "铁锭",
    gold_ingot: "金锭",
    diamond: "钻石",
    emerald: "绿宝石",
    netherite_ingot: "下界合金锭",
    leather: "皮革",
    stick: "木棍",
    arrow: "箭",
    snowball: "雪球",
    egg: "鸡蛋",
    cobblestone: "圆石",
    oak_planks: "橡木木板",
  },
};
export function ItemChoices() {
  const snapshot = useProjectStore((s) => s.snapshot);
  const references = useProjectStore((s) => s.references);
  return useMemo(() => {
    const vfs = VirtualFileSystem.fromSnapshot(snapshot);
    const choices: Record<keyof typeof examples, Map<string, string>> = {
      block: new Map(),
      item: new Map(),
      entity: new Map(),
    };
    for (const kind of ["block", "entity", "item"] as const)
      for (const [key, name] of Object.entries(examples[kind]))
        choices[kind].set("minecraft:" + key, name);
    for (const item of listRegisteredItems(vfs))
      if (!item.parseError)
        choices.item.set(item.identifier, item.displayNameZh || item.displayNameEn || "项目物品");
    for (const path of vfs.listFiles("BP/")) {
      const kind = path.startsWith("BP/blocks/")
        ? "block"
        : path.startsWith("BP/entities/")
          ? "entity"
          : null;
      if (!kind || !path.endsWith(".json")) continue;
      try {
        const id =
          vfs.readJson<Record<string, { description?: { identifier?: string } }>>(path)?.[
            "minecraft:" + kind
          ]?.description?.identifier;
        if (id) choices[kind].set(id, "项目内容");
      } catch {
        continue;
      }
    }
    return (
      <>
        <datalist id="item-icons">
          {Array.from(references.nodes.values())
            .filter((n) => n.kind === "icon" && n.status === "local")
            .map((n) => (
              <option key={n.key} value={n.id} />
            ))}
        </datalist>
        <datalist id="item-text-colors">
          {Object.keys(hoverColors).map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
        <datalist id="damage-causes">
          {causes.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
        {Object.entries(choices).map(([kind, map]) => (
          <datalist key={kind} id={"ids-" + kind}>
            {Array.from(map, ([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </datalist>
        ))}
      </>
    );
  }, [snapshot, references]);
}
type Row = Record<string, unknown>;
const object = (v: unknown): v is Row => !!v && typeof v === "object" && !Array.isArray(v);
const initial: Record<string, unknown> = {
  durability_thresholds: { durability: 10, particle_type: "smoke" },
  absorbable_causes: "entity_attack",
  allowed_items: "minecraft:iron_ingot",
  banned_items: "minecraft:shulker_box",
  destroy_speeds: { block: "minecraft:stone", speed: 8 },
  repair_items: { items: ["minecraft:iron_ingot"], repair_amount: 100 },
  ammunition: {
    item: "minecraft:arrow",
    search_inventory: true,
    use_offhand: true,
    use_in_creative: true,
  },
  use_on: "minecraft:stone",
  dispense_on: "minecraft:stone",
  plant_at: "minecraft:farmland",
};
function idInput(value: unknown, set: (s: string) => void, kind: string, label: string) {
  if (kind === "item")
    return <ItemSelector label={label} list="ids-item" value={String(value ?? "")} change={set} />;
  return (
    <input
      aria-label={label}
      className="control w-full flex-1"
      list={"ids-" + kind}
      value={String(value ?? "")}
      placeholder="输入或选择 ID"
      onChange={(e) => set(e.target.value)}
    />
  );
}
function BlockChoice({
  value,
  set,
  allowTag,
}: { value: unknown; set: (v: unknown) => void; allowTag: boolean }) {
  const descriptor = object(value) ? value : {};
  if (allowTag && typeof descriptor.tags === "string") {
    const tag = descriptor.tags.match(/^(?:q|query)\.any_tag\('([^']*)'\)$/);
    return (
      <div className="flex min-w-0 gap-1.5">
        <button
          type="button"
          className="action ghost-outline px-2.5 text-[13px]"
          onClick={() => set("minecraft:stone")}
        >
          改用方块
        </button>
        <input
          aria-label={tag ? "方块标签" : "标签表达式"}
          className="control min-w-0 flex-1"
          value={tag ? tag[1] : descriptor.tags}
          onChange={(e) =>
            set({
              ...descriptor,
              tags: tag ? "q.any_tag('" + e.target.value.replace(/'/g, "") + "')" : e.target.value,
            })
          }
        />
      </div>
    );
  }
  return (
    <div className="flex min-w-0 gap-1.5">
      {idInput(
        object(value) ? value.name : value,
        (name) => set(object(value) ? { ...value, name } : name),
        "block",
        "方块 ID",
      )}
      {allowTag && (
        <button
          type="button"
          className="action ghost-outline px-2.5 text-[13px]"
          onClick={() => set({ tags: "q.any_tag('stone')" })}
        >
          改用标签
        </button>
      )}
    </div>
  );
}

const causes = [
  "entity_attack",
  "projectile",
  "fire",
  "fire_tick",
  "lava",
  "fall",
  "drowning",
  "suffocation",
  "block_explosion",
  "entity_explosion",
  "magic",
  "lightning",
  "wither",
  "thorns",
  "contact",
  "freezing",
  "falling_block",
  "sonic_boom",
  "mace_smash",
];

function itemChoice(
  value: unknown,
  change: (next: unknown) => void,
  label: string,
  clear?: () => void,
) {
  const row = object(value) ? value : {};
  const tag = typeof row.tags === "string";
  const key = tag ? "tags" : "item" in row ? "item" : "name";
  return (
    <div className="flex min-w-0 flex-1 gap-1.5">
      {tag ? (
        <input
          className="control min-w-0 flex-1"
          aria-label={label + "标签表达式"}
          value={String(row.tags)}
          onChange={(e) => change({ ...row, tags: e.target.value })}
        />
      ) : (
        idInput(
          object(value) ? row[key] : value,
          (id) => change(object(value) ? { ...row, [key]: id } : id),
          "item",
          label,
        )
      )}
      <button
        type="button"
        className="action ghost-outline px-2.5 text-[13px]"
        onClick={() =>
          change(tag ? "minecraft:iron_ingot" : { tags: "q.any_tag('minecraft:planks')" })
        }
      >
        {tag ? "改用物品" : "改用标签"}
      </button>
      {clear && (
        <button
          type="button"
          className="action ghost-outline px-2 text-zinc-400 hover:text-zinc-100"
          aria-label="清除转化"
          title="清除转化"
          onClick={clear}
        >
          <X size={15} />
        </button>
      )}
    </div>
  );
}

function IconChoices({ value, change }: { value: unknown; change: (v: unknown) => void }) {
  const icon = object(value) ? value : {};
  const textures: Row = object(icon.textures)
    ? icon.textures
    : { default: typeof value === "string" ? value : icon.texture };
  const labels: Record<string, string> = {
    default: "默认图标",
    bundle_open_front: "收纳袋展开正面",
    bundle_open_back: "收纳袋展开背面",
  };
  const extraSlots = Array.from(
    new Set([...Object.keys(labels), ...Object.keys(textures)]),
  ).filter((slot) => slot !== "default");
  const hasExtraValue = extraSlots.some((slot) => Boolean(textures[slot]));
  const [showExtra, setShowExtra] = useState(false);
  const expanded = showExtra || hasExtraValue;

  const updateSlot = (slot: string, nextValue: string) => {
    const updated = { ...textures, [slot]: nextValue };
    if (!nextValue && slot !== "default") delete updated[slot];
    if (typeof value === "string" && slot === "default") return change(nextValue);
    const result: Row = { ...icon, textures: updated };
    delete result.texture;
    change(result);
  };

  return (
    <div className="grid gap-2.5">
      <label className="grid gap-1.5 text-[13px] font-medium text-zinc-300">
        {labels.default}
        <input
          className="control w-full"
          placeholder="图标键名，例如 myteam_item"
          list="item-icons"
          value={String(textures.default ?? "")}
          onChange={(e) => updateSlot("default", e.target.value)}
        />
      </label>
      <div className="grid gap-2">
        <button
          type="button"
          className="inline-flex w-fit items-center gap-1 text-[13px] text-zinc-300 transition-colors hover:text-zinc-200 disabled:cursor-default disabled:hover:text-zinc-400"
          aria-expanded={expanded}
          disabled={hasExtraValue}
          onClick={() => setShowExtra((prev) => !prev)}
        >
          {expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          收纳袋展开图标（可选）
        </button>
        {expanded && (
          <div className="grid gap-2.5 sm:grid-cols-2">
            {extraSlots.map((slot) => (
              <label className="grid gap-1.5 text-[13px] font-medium text-zinc-300" key={slot}>
                {labels[slot] ?? slot}
                <input
                  className="control w-full"
                  placeholder="可选"
                  list="item-icons"
                  value={String(textures[slot] ?? "")}
                  onChange={(e) => updateSlot(slot, e.target.value)}
                />
              </label>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function numericGroup(field: ComponentFieldSpec, value: unknown, change: (v: unknown) => void) {
  const conditions = field.type === "conditions";
  const chance = field.key === "damage_chance";
  const defaults: Record<string, number> = conditions
    ? { max_duration: -1, min_speed: 0, min_relative_speed: 0 }
    : chance
      ? { min: 100, max: 100 }
      : { min: 0, max: 3 };
  const row = object(value) ? value : {};
  const labels: Record<string, string> = {
    max_duration: "持续刻数（-1 不限）",
    min_speed: "最低自身速度",
    min_relative_speed: "最低相对速度",
    min: "最小值",
    max: "最大值",
  };
  if (value === undefined) {
    return (
      <button
        type="button"
        className="action ghost-outline w-full justify-center text-[13px]"
        onClick={() => change(defaults)}
      >
        <Plus size={14} />
        设置{field.label}
      </button>
    );
  }
  return (
    <div className="grid gap-2.5 rounded-lg border border-ink/8 bg-zinc-950/45 p-2.5 text-[13px]">
      <div className={`grid gap-2 ${conditions ? "grid-cols-1 sm:grid-cols-3" : "grid-cols-2"}`}>
        {Object.entries(defaults).map(([key, def]) => (
          <label key={key} className="grid min-w-0 gap-1 text-zinc-400">
            <span className="truncate">{labels[key]}</span>
            <input
              className="control w-full tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
              type="number"
              step={chance || key === "max_duration" ? 1 : "any"}
              min={key === "max_duration" ? -1 : 0}
              max={chance ? 100 : key === "max_duration" ? 32767 : undefined}
              value={String(row[key] ?? def)}
              onFocus={(e) => e.target.select()}
              onChange={(e) => change({ ...row, [key]: Number(e.target.value) })}
            />
          </label>
        ))}
      </div>
      <div className="flex justify-end">
        <button
          type="button"
          className="text-[13px] text-zinc-400 transition-colors hover:text-zinc-200"
          onClick={() => change(undefined)}
        >
          {conditions ? "关闭此效果" : "恢复默认范围"}
        </button>
      </div>
    </div>
  );
}

function dyeColor(value: unknown, change: (v: unknown) => void) {
  const hex = Array.isArray(value)
    ? "#" + value.map((n) => Number(n).toString(16).padStart(2, "0")).join("")
    : String(value ?? "#ffffff");
  return (
    <label className="flex items-center gap-3">
      <input
        aria-label="默认染色"
        type="color"
        className="h-9 w-16 cursor-pointer"
        value={hex}
        onChange={(e) => {
          const color = e.target.value;
          change(
            typeof value === "string"
              ? color
              : [1, 3, 5].map((i) => Number.parseInt(color.slice(i, i + 2), 16)),
          );
        }}
      />
      <code className="text-sm">{hex.toUpperCase()}</code>
    </label>
  );
}

export function ItemRules({
  field,
  value,
  change,
  namespace,
}: { field: ComponentFieldSpec; value: unknown; change: (v: unknown) => void; namespace: string }) {
  const key = field.key;
  if (field.type === "icons") return <IconChoices value={value} change={change} />;
  if (field.type === "color") return dyeColor(value, change);
  if (field.type === "range" || field.type === "conditions")
    return numericGroup(field, value, change);
  if (field.type === "textColor")
    return (
      <div className="flex items-center gap-2">
        <span
          className="size-7 shrink-0 rounded-md border border-ink/20"
          style={{ backgroundColor: hoverColors[String(value)] }}
        />
        <input
          className="control min-w-0 flex-1"
          aria-label={field.label}
          list="item-text-colors"
          value={String(value ?? "")}
          onChange={(e) => change(e.target.value)}
        />
      </div>
    );
  if (field.type === "item")
    return itemChoice(
      value,
      change,
      field.label,
      value !== undefined ? () => change(undefined) : undefined,
    );
  if (field.type === "interaction")
    return (
      <div className="flex flex-wrap gap-2">
        <select
          className="control sm:w-36"
          aria-label="显示方式"
          value={typeof value === "string" ? "text" : String(value)}
          onChange={(e) => change(e.target.value === "text" ? "使用" : e.target.value === "true")}
        >
          <option value="true">默认</option>
          <option value="false">隐藏</option>
          <option value="text">自定义</option>
        </select>
        {typeof value === "string" && (
          <input
            aria-label="按钮文字"
            className="control min-w-0 flex-1"
            value={value}
            onChange={(e) => change(e.target.value)}
          />
        )}
      </div>
    );
  if (field.type === "entity") return idInput(value, change, "entity", field.label);
  if (field.type === "block") return <BlockChoice value={value} set={change} allowTag={false} />;
  const rows: unknown[] = Array.isArray(value) ? value : [];
  const add = () =>
    change([...rows, key === "tags" ? namespace + ":material" : structuredClone(initial[key])]);
  return (
    <div className="grid gap-2">
      {rows.map((entry, index) => {
        const row = object(entry) ? entry : {};
        const replace = (v: unknown) => change(rows.map((old, i) => (i === index ? v : old)));
        const patch = (v: Row) => replace({ ...row, ...v });
        const amount = (prop: string, label: string, stacked = false) => (
          <label
            className={
              stacked
                ? "grid min-w-0 gap-1 text-[13px] text-zinc-300"
                : "flex items-center justify-between gap-2 text-[13px] text-zinc-400"
            }
          >
            <span>{label}</span>
            <input
              className={`control tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none ${stacked ? "w-full" : "w-28"}`}
              type={typeof row[prop] === "string" ? "text" : "number"}
              min={0}
              step="any"
              value={String(row[prop] ?? "")}
              onFocus={(e) => e.target.select()}
              onChange={(e) =>
                patch({
                  [prop]:
                    e.target.type === "text" ? e.target.value : Math.max(0, Number(e.target.value)),
                })
              }
            />
          </label>
        );
        const items = Array.isArray(row.items) ? row.items : [row.items];
        return (
          <div
            key={index}
            className="flex min-w-0 items-start gap-2 rounded-lg border border-ink/8 bg-zinc-950/45 p-2.5"
          >
            <div className="grid min-w-0 flex-1 gap-2">
              {key === "destroy_speeds" ? (
                <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_7.5rem] sm:items-end">
                  <div className="grid min-w-0 gap-1 text-[13px] text-zinc-300">
                    <span>方块或标签</span>
                    <BlockChoice value={row.block} set={(block) => patch({ block })} allowTag />
                  </div>
                  {amount("speed", "挖掘速度", true)}
                </div>
              ) : key === "repair_items" ? (
                <>
                  {items.map((item, i) => (
                    <div className="flex min-w-0 gap-1.5" key={i}>
                      {itemChoice(
                        item,
                        (id) => patch({ items: items.map((old, j) => (i === j ? id : old)) }),
                        "修复材料",
                      )}
                      {items.length > 1 && (
                        <button
                          type="button"
                          className="action ghost-outline px-2 text-[13px] text-zinc-400 hover:text-red-300"
                          onClick={() => patch({ items: items.filter((_, j) => i !== j) })}
                        >
                          移除
                        </button>
                      )}
                    </div>
                  ))}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                    <button
                      type="button"
                      className="action ghost-outline min-h-8 px-2.5 text-[13px]"
                      onClick={() => patch({ items: [...items, "minecraft:diamond"] })}
                    >
                      <Plus size={13} />
                      同组材料
                    </button>
                    {amount("repair_amount", "恢复耐久")}
                  </div>
                </>
              ) : key === "ammunition" ? (
                <>
                  {itemChoice(row.item, (item) => patch({ item }), "弹药 ID")}
                  <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-[13px] text-zinc-300">
                    {Object.entries({
                      search_inventory: "搜索背包",
                      use_offhand: "使用副手",
                      use_in_creative: "创造模式可用",
                    }).map(([prop, name]) => (
                      <label key={prop} className="inline-flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          className="accent-emerald-500"
                          checked={!!row[prop]}
                          onChange={(e) => patch({ [prop]: e.target.checked })}
                        />
                        {name}
                      </label>
                    ))}
                  </div>
                </>
              ) : key === "allowed_items" || key === "banned_items" ? (
                itemChoice(entry, replace, field.label)
              ) : key === "absorbable_causes" ? (
                <input
                  className="control w-full"
                  list="damage-causes"
                  aria-label="伤害来源"
                  value={String(entry)}
                  onChange={(e) => replace(e.target.value)}
                />
              ) : key === "durability_thresholds" ? (
                <div className="grid gap-2 sm:grid-cols-3">
                  {amount("durability", "剩余耐久不超过", true)}
                  <label className="grid min-w-0 gap-1 text-[13px] text-zinc-300">
                    粒子效果
                    <select
                      className="control w-full"
                      value={String(row.particle_type ?? "none")}
                      onChange={(e) => patch({ particle_type: e.target.value })}
                    >
                      {particles.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="grid min-w-0 gap-1 text-[13px] text-zinc-300">
                    音效事件
                    <input
                      className="control w-full"
                      placeholder="可选"
                      value={String(row.sound_event ?? "")}
                      onChange={(e) => patch({ sound_event: e.target.value || undefined })}
                    />
                  </label>
                </div>
              ) : key === "tags" ? (
                <input
                  aria-label="标签"
                  className="control w-full"
                  value={String(entry)}
                  onChange={(e) => replace(e.target.value)}
                />
              ) : (
                <BlockChoice value={entry} set={replace} allowTag={key !== "plant_at"} />
              )}
            </div>
            <button
              type="button"
              aria-label={"删除" + field.label + (index + 1)}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-red-500/10 hover:text-red-300"
              onClick={() => change(rows.filter((_, i) => i !== index))}
            >
              <Trash2 size={15} />
            </button>
          </div>
        );
      })}
      <button type="button" className="action ghost-outline w-full justify-center text-[13px]" onClick={add}>
        <Plus size={14} />
        添加{field.label}
      </button>
    </div>
  );
}
