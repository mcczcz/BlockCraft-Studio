import {
  PLACEHOLDER_PNG_BASE64,
  type Recipe,
  VirtualFileSystem,
  emptyRecipe,
  listRegisteredItems,
  recipeDocument,
  projectFormatVersion,
  readRecipe,
  recipeItemId,
  recipeInputs,
  listRecipeStations,
  defaultStation,
} from "@mc-studio/bedrock";
import {
  ArrowRight,
  FlaskConical,
  Hammer,
  Box,
  ChevronRight,
  Code2,
  Eraser,
  Flame,
  Gem,
  Grid3X3,
  Plus,
  Shuffle,
  Trash2,
} from "lucide-react";
import { useMemo, useState } from "react";
import { useProjectStore } from "../store/projectStore.js";
import { Panel } from "./Panel.js";
import { getIllustration, TemplateArt } from "./ItemArt.js";
import { useVanilla, textureFor, useVanillaStationTags } from "../vanilla.js";
import { VanillaButton } from "./VanillaPicker.js";
import { EditorAI } from "./assistant/EditorAI.js";

export const types = {
  shaped: { label: "有序合成", icon: Grid3X3 },
  shapeless: { label: "无序合成", icon: Shuffle },
  furnace: { label: "熔炼", icon: Flame },
  brewing_mix: { label: "酿造混合", icon: FlaskConical },
  brewing_container: { label: "酿造容器", icon: FlaskConical },
  smithing_transform: { label: "锻造升级", icon: Hammer },
  smithing_trim: { label: "锻造纹饰", icon: Hammer },
};
const vanilla: Record<string, string> = {
  stick: "木棍",
  iron_ingot: "铁锭",
  gold_ingot: "金锭",
  diamond: "钻石",
  emerald: "绿宝石",
  netherite_ingot: "下界合金锭",
  coal: "煤炭",
  charcoal: "木炭",
  redstone: "红石粉",
  lapis_lazuli: "青金石",
  copper_ingot: "铜锭",
  quartz: "下界石英",
  oak_planks: "橡木木板",
  oak_log: "橡木原木",
  cobblestone: "圆石",
  stone: "石头",
  sand: "沙子",
  glass: "玻璃",
  raw_iron: "粗铁",
  raw_gold: "粗金",
  raw_copper: "粗铜",
  iron_ore: "铁矿石",
  gold_ore: "金矿石",
  string: "线",
  leather: "皮革",
  feather: "羽毛",
  flint: "燧石",
  paper: "纸",
  book: "书",
  bone: "骨头",
  apple: "苹果",
  wheat: "小麦",
  bread: "面包",
  sugar: "糖",
  egg: "鸡蛋",
  beef: "生牛肉",
  cooked_beef: "牛排",
  torch: "火把",
  chest: "箱子",
  furnace: "熔炉",
  crafting_table: "工作台",
  iron_sword: "铁剑",
  diamond_sword: "钻石剑",
};
interface Choice {
  id: string;
  name: string;
  image?: string;
  custom?: boolean;
  illustration?: ReturnType<typeof getIllustration>;
}
const basic: Choice[] = Object.entries(vanilla).map(([id, name]) => ({
  id: "minecraft:" + id,
  name,
}));
const dragType = "application/x-mc-studio-item";
function icon(item: Choice) {
  if (item.image && item.image !== PLACEHOLDER_PNG_BASE64)
    return (
      <img
        draggable={false}
        className="size-7 shrink-0 object-contain [image-rendering:pixelated]"
        src={"data:image/png;base64," + item.image}
        alt=""
      />
    );
  if (item.illustration)
    return (
      <span className="block size-7 shrink-0" title="默认图示">
        <TemplateArt id={item.illustration} />
      </span>
    );
  return item.custom ? (
    <Box size={20} className="shrink-0 text-emerald-300" />
  ) : (
    <Gem size={17} className="shrink-0 text-sky-300" />
  );
}

interface Props {
  initial?: Recipe;
  path?: string;
  output?: string;
  onClose: () => void;
  onSaved: () => void;
}

export function RecipeEditor({ initial, path, output, onClose, onSaved }: Props) {
  const namespace = useProjectStore((s) => s.namespace);
  const snapshot = useProjectStore((s) => s.snapshot);
  const saveRecipe = useProjectStore((s) => s.saveRecipe);
  const { assets, error: assetError } = useVanilla();
  const [template, setTemplate] = useState<string>();
  const [visibleCount, setVisibleCount] = useState(60);
  const [recipe, setRecipe] = useState(() => initial ?? emptyRecipe(namespace, output));
  const [active, setActive] = useState(0);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [dirty, setDirty] = useState(false);
  const [preview, setPreview] = useState(false);
  const [stationInput, setStationInput] = useState("");
  const [drafts, setDrafts] = useState<Partial<Record<Recipe["kind"], Recipe>>>({});
  const [stationError, setStationError] = useState("");
  const aiDirty = dirty || !!stationInput.trim();
  const choices = useMemo<Choice[]>(() => {
    const project: Choice[] = listRegisteredItems(VirtualFileSystem.fromSnapshot(snapshot))
      .filter((i) => !i.parseError)
      .map((i) => ({
        id: i.identifier,
        name: i.displayNameZh || i.displayNameEn || i.identifier,
        image: i.iconBase64,
        custom: true,
        illustration: getIllustration(i.components),
      }));
    const taken = new Set(project.map((item) => item.id));
    const base: Choice[] = assets
      ? Object.entries(assets.names).map(([key, [name, texture]]) => ({
          id: "minecraft:" + key,
          name: vanilla[key] ?? name,
          image: textureFor(assets, snapshot, texture),
        }))
      : basic;
    return [...project, ...base.filter((row) => !taken.has(row.id))];
  }, [snapshot, assets]);
  const search = query.trim().toLowerCase();
  const visible = choices.filter(
    (i) => i.name.toLowerCase().includes(search) || i.id.toLowerCase().includes(search),
  );
  const { kind, slots, identifier } = recipe;
  const vanillaTags = useVanillaStationTags(kind);
  const projectStations = useMemo(
    () => listRecipeStations(VirtualFileSystem.fromSnapshot(snapshot), kind),
    [snapshot, kind],
  );
  const stationOptions = new Map<string, string>();
  for (const id of vanillaTags) {
    const name = assets?.names[id]?.[0] ?? assets?.names[id + "_block"]?.[0] ?? vanilla[id] ?? id;
    stationOptions.set(id, name);
  }
  for (const { id, label } of projectStations) {
    if (!stationOptions.has(id) || (label !== id && !vanillaTags.has(id)))
      stationOptions.set(id, label);
  }
  for (const id of recipe.stations)
    if (id !== "deprecated" && !stationOptions.has(id)) stationOptions.set(id, id);
  function addStation() {
    const tag = stationInput.trim();
    if (!tag) return;
    if (tag === "deprecated") {
      setStationError("deprecated 是停用标记，请填写工作站标签。");
      return;
    }
    if (recipe.stations.includes(tag)) {
      setStationError("已选择此工作站标签。");
      return;
    }
    change({ stations: [...recipe.stations, tag] });
    setStationInput("");
    setStationError("");
  }
  function switchKind(next: Recipe["kind"]) {
    if (next === kind) return;
    setDrafts({ ...drafts, [kind]: recipe });
    const grid = next === "shaped" || next === "shapeless";
    const fresh = emptyRecipe(namespace, output);
    const nextDraft = drafts[next] ?? {
      ...fresh,
      kind: next,
      identifier,
      stations: [defaultStation(next)],
      output: next === "smithing_trim" ? "" : recipe.output,
      ...(grid && crafting
        ? { slots, count: recipe.count, extraResults: recipe.extraResults, unlock: recipe.unlock }
        : {}),
    };
    setRecipe(nextDraft);
    setDirty(true);
    setError("");
    setStationInput("");
    setStationError("");
    setActive(0);
  }
  const furnace = kind === "furnace";
  const crafting = kind === "shaped" || kind === "shapeless";
  const trim = kind === "smithing_trim";
  const limit = recipeInputs[kind].length || 9;
  const labels: Record<string, string> = {
    input: furnace ? "原料" : kind === "brewing_mix" ? "基础药水" : "容器",
    reagent: "酿造材料",
    template: "锻造模板",
    base: "基础物品",
    addition: "附加材料",
  };
  const slotLabel = (i: number) =>
    i === 9 ? "产物" : (labels[recipeInputs[kind][i]!] ?? "材料 " + (i + 1));
  const extras = recipe.extraResults ?? [];
  const rules = Array.isArray(recipe.unlock) ? recipe.unlock : recipe.unlock ? [recipe.unlock] : [];
  function setRules(next: typeof rules) {
    change({
      unlock:
        next.length === 1 && "context" in next[0]! && !Array.isArray(recipe.unlock)
          ? next[0]
          : next.length
            ? next
            : undefined,
    });
  }
  function change(patch: Partial<Recipe>) {
    setError("");
    setDirty(true);
    setRecipe({ ...recipe, ...patch });
  }
  function close() {
    if (!dirty || window.confirm("要放弃未保存的配方修改吗？")) onClose();
  }
  function place(index: number, id: string) {
    if (index === 9) {
      change({
        output: id,
        ...(identifier === namespace + ":" && id
          ? { identifier: namespace + ":" + id.split(":")[1] }
          : {}),
      });
    } else {
      const next = slots.slice();
      next[index] = id;
      change({ slots: next });
      setActive(!id ? index : index + 1 >= limit ? (trim ? 0 : 9) : index + 1);
    }
  }
  function slot(index: number) {
    const result = index === 9;
    const id = result ? recipe.output : slots[index];
    const item = choices.find((i) => i.id === id);
    const label = slotLabel(index);
    return (
      <button
        type="button"
        key={index}
        aria-label={label + " " + (id || "空")}
        title={id || label}
        aria-pressed={active === index}
        className={`flex min-w-0 flex-col items-center justify-center gap-1 rounded-lg border bg-zinc-900 shadow-inner hover:border-zinc-400 aria-pressed:border-emerald-400 aria-pressed:bg-emerald-400/10 ${result ? "size-[clamp(3.5rem,16vw,5rem)] border-emerald-600/60" : "aspect-square w-full border-ink/12"}`}
        onClick={() => setActive(index)}
        onContextMenu={(e) => {
          e.preventDefault();
          place(index, "");
        }}
        draggable={!!id}
        onDragStart={(e) => {
          if (id) e.dataTransfer.setData(dragType, id);
        }}
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes(dragType)) {
            e.preventDefault();
            setActive(index);
          }
        }}
        onDrop={(e) => {
          e.preventDefault();
          const value = e.dataTransfer.getData(dragType);
          if (value) place(index, value);
        }}
      >
        {id ? (
          <>
            {item ? icon(item) : <Box size={18} />}
            <span className="max-w-full truncate px-1 text-[11px]">
              {item?.name ?? (id.startsWith("#") ? "#" : "") + id.split(":").at(-1)}
            </span>
          </>
        ) : (
          <Plus size={16} className="text-zinc-500" />
        )}
      </button>
    );
  }
  const manual = search.includes(":") ? search : "minecraft:" + search;
  return (
    <Panel title={path ? "编辑配方" : "新建配方"} layout="editor" onClose={close}>
      <div className="grid min-h-0 flex-1 content-start overflow-y-auto md:grid-cols-[minmax(0,1fr)_minmax(17rem,34%)] md:grid-rows-[minmax(0,1fr)] md:overflow-hidden">
        <div className="min-w-0 space-y-4 p-3 sm:p-5 md:overflow-y-auto">
          {path || template ? (
            <p className="break-all text-xs text-zinc-400">
              {types[kind].label} · {path ?? "原版配方模板 · 保留原版 ID 可覆盖同名配方"}
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-zinc-950 p-1 sm:grid-cols-4">
              {(Object.keys(types) as Recipe["kind"][]).map((k) => {
                const { icon: Icon, label } = types[k];
                return (
                  <button
                    key={k}
                    type="button"
                    aria-pressed={kind === k}
                    className="action flex-1 gap-1 px-1 text-xs sm:text-sm"
                    onClick={() => {
                      switchKind(k);
                    }}
                  >
                    <Icon size={16} />
                    {label}
                  </button>
                );
              })}
            </div>
          )}
          <label className="grid gap-1.5 text-xs text-zinc-400">
            配方 ID
            <input
              aria-label="配方 ID"
              autoCapitalize="off"
              spellCheck={false}
              className="control w-full font-mono"
              value={identifier}
              onChange={(e) => change({ identifier: e.target.value.trim() })}
            />
          </label>
          <div className="space-y-4 rounded-xl border border-ink/8 bg-zinc-950/70 p-3 sm:p-5">
            <div className="flex items-center justify-between gap-2 text-xs text-zinc-400">
              <span>
                {furnace
                  ? "单个原料 → 单个产物"
                  : kind === "shaped"
                    ? "按摆放位置合成"
                    : kind === "shapeless"
                      ? "材料顺序不限"
                      : trim
                        ? "为基础装备添加纹饰，保留原有属性"
                        : types[kind].label}
              </span>
              <button
                type="button"
                className="action min-h-8 px-1 text-xs"
                onClick={() => {
                  change({ slots: Array(9).fill("") });
                  setActive(0);
                }}
              >
                <Trash2 size={13} />
                清空材料
              </button>
            </div>
            <div className="flex items-center justify-center gap-2 sm:gap-6">
              <div
                className={
                  furnace
                    ? "w-20"
                    : limit === 2
                      ? "grid w-full max-w-44 grid-cols-2 gap-1.5"
                      : "grid w-full max-w-60 grid-cols-3 gap-1.5"
                }
              >
                {Array.from({ length: limit }, (_, i) =>
                  crafting ? (
                    slot(i)
                  ) : (
                    <div key={i} className="min-w-0 text-center text-xs text-zinc-400">
                      {slotLabel(i)}
                      {slot(i)}
                    </div>
                  ),
                )}
              </div>
              {!trim && (
                <>
                  {furnace ? (
                    <Flame className="shrink-0 text-orange-400" />
                  ) : (
                    <ArrowRight className="shrink-0 text-zinc-500" size={20} />
                  )}
                  <div className="shrink-0">{slot(9)}</div>
                </>
              )}
            </div>
            <div className="flex items-center gap-2 border-t border-ink/8 pt-2 text-xs">
              <span className="min-w-0 flex-1 truncate text-emerald-300">
                {slotLabel(active)} ·{" "}
                {(active === 9 ? recipe.output : slots[active]) || "请选择或拖入物品"}
              </span>
              <button
                type="button"
                className="action min-h-8 px-2 text-xs"
                onClick={() => place(active, "")}
              >
                <Eraser size={14} />
                清除此格
              </button>
            </div>
            {active < 9 && (
              <div className="flex gap-2">
                {(crafting || trim || furnace) && (
                  <select
                    className="control"
                    aria-label="原料类型"
                    value={slots[active]?.startsWith("#") ? "tag" : "item"}
                    onChange={(e) => {
                      const next = slots.slice();
                      next[active] =
                        (e.target.value === "tag" ? "#" : "") +
                        (slots[active] ?? "").replace(/^#/, "");
                      change({ slots: next });
                    }}
                  >
                    <option value="item">物品</option>
                    <option value="tag">标签 tag</option>
                  </select>
                )}
                <input
                  className="control min-w-0 flex-1 font-mono"
                  aria-label={slotLabel(active) + " ID"}
                  placeholder={
                    slots[active]?.startsWith("#")
                      ? "minecraft:planks"
                      : kind === "brewing_mix" && active === 0
                        ? "minecraft:potion_type:awkward"
                        : "minecraft:stone"
                  }
                  value={slots[active]?.replace(/^#/, "") ?? ""}
                  onChange={(e) => {
                    const next = slots.slice();
                    next[active] =
                      (slots[active]?.startsWith("#") ? "#" : "") + e.target.value.trim();
                    change({ slots: next });
                  }}
                />
              </div>
            )}
          </div>
          {crafting || furnace ? (
            <fieldset className="grid min-w-0 gap-2">
              <legend className="mb-2 text-xs text-zinc-400">适用工作站 · 可多选</legend>
              <div className="flex max-h-44 flex-wrap gap-1 overflow-y-auto">
                {Array.from(stationOptions, ([tag, label]) => {
                  const selected = recipe.stations.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      title={tag}
                      aria-pressed={selected}
                      className="action max-w-full flex-wrap break-all px-2 text-xs"
                      onClick={() => {
                        setStationError("");
                        change({
                          stations: selected
                            ? recipe.stations.filter((t) => t !== tag)
                            : [...recipe.stations, tag],
                        });
                      }}
                    >
                      {label}
                      {label !== tag && !vanillaTags.has(tag) && (
                        <code className="text-[11px] opacity-75">{tag}</code>
                      )}
                    </button>
                  );
                })}
              </div>
              <div className="flex gap-2">
                <input
                  className="control min-w-0 flex-1 font-mono text-xs"
                  aria-label="自定义工作站标签"
                  placeholder={
                    furnace ? "熔炼标签，例如 alloy_furnace" : "合成标签，例如 gem_workbench"
                  }
                  value={stationInput}
                  onChange={(event) => {
                    setStationInput(event.target.value);
                    setStationError("");
                  }}
                  onKeyDown={(event) => {
                    if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
                    event.preventDefault();
                    addStation();
                  }}
                />
                <button
                  type="button"
                  className="action"
                  disabled={!stationInput.trim()}
                  onClick={addStation}
                >
                  <Plus size={14} />
                  添加标签
                </button>
              </div>
              {stationError && (
                <p role="alert" className="text-xs text-amber-300">
                  {stationError}
                </p>
              )}
              <p className="text-xs leading-relaxed text-zinc-400">
                {furnace
                  ? "自定义熔炉需由模组实现熔炼逻辑，请填写它能识别的配方标签。"
                  : "自定义工作台按 crafting_tags 匹配配方。多个工作台可以共用同一标签。"}
              </p>
            </fieldset>
          ) : (
            <p className="text-xs text-zinc-400">工作站 · {recipe.stations.join("、")}</p>
          )}
          {!trim && (
            <div className="flex gap-2">
              <label className="grid min-w-0 flex-1 gap-1.5 text-xs text-zinc-400">
                产物 ID
                <input
                  className="control w-full font-mono"
                  autoCapitalize="off"
                  placeholder={
                    kind === "brewing_mix" ? "minecraft:potion_type:strength" : "minecraft:torch"
                  }
                  value={recipe.output}
                  onFocus={() => setActive(9)}
                  onChange={(e) => change({ output: e.target.value.trim() })}
                />
              </label>
              {crafting && (
                <label className="grid w-20 gap-1.5 text-xs text-zinc-400">
                  数量
                  <input
                    className="control w-full"
                    type="number"
                    min={1}
                    max={64}
                    value={recipe.count || ""}
                    onChange={(e) => change({ count: Number(e.target.value) })}
                  />
                </label>
              )}
            </div>
          )}
          {crafting && (
            <div className="space-y-2">
              {extras.map((item, i) => {
                function patch(fields: Partial<typeof item>) {
                  change({
                    extraResults: extras.map((v, j) => (i === j ? { ...v, ...fields } : v)),
                  });
                }
                return (
                  <div className="flex gap-2" key={i}>
                    <input
                      className="control min-w-0 flex-1"
                      placeholder="附加产物 ID"
                      aria-label={"产物 " + (i + 2)}
                      value={item.item}
                      onChange={(e) => patch({ item: e.target.value.trim() })}
                    />
                    <input
                      type="number"
                      className="control w-20"
                      aria-label={"产物数量 " + (i + 2)}
                      min={1}
                      max={64}
                      value={item.count ?? 1}
                      onChange={(e) => patch({ count: Number(e.target.value) })}
                    />
                    <button
                      type="button"
                      className="action danger"
                      onClick={() => change({ extraResults: extras.filter((_, j) => i !== j) })}
                    >
                      移除
                    </button>
                  </div>
                );
              })}
              <button
                type="button"
                className="action ghost-outline"
                onClick={() => change({ extraResults: [...extras, { item: "", count: 1 }] })}
              >
                ＋ 添加产物
              </button>
            </div>
          )}
          {(crafting || furnace || rules.length > 0) && (
            <div className="space-y-2">
              <h3 className="text-sm">配方解锁 · unlock</h3>
              {rules.map((rule, i) => {
                const key = "context" in rule ? "context" : "tag" in rule ? "tag" : "item";
                const replace = (r: typeof rule) =>
                  setRules(rules.map((entry, j) => (j === i ? r : entry)));
                return (
                  <div className="flex gap-2" key={i}>
                    <select
                      aria-label="解锁类型"
                      className="control"
                      value={key}
                      onChange={(e) =>
                        replace({
                          [e.target.value]: e.target.value === "context" ? "AlwaysUnlocked" : "",
                        })
                      }
                    >
                      <option value="item">物品</option>
                      <option value="tag">标签</option>
                      <option value="context">情境</option>
                    </select>
                    <input
                      className="control min-w-0 flex-1"
                      aria-label="解锁条件"
                      list={key === "context" ? "recipe-contexts" : undefined}
                      value={String(rule[key] ?? "")}
                      placeholder={key === "tag" ? "minecraft:planks" : "minecraft:stick"}
                      onChange={(e) => replace({ ...rule, [key]: e.target.value.trim() })}
                    />
                    <button
                      className="action danger"
                      type="button"
                      onClick={() => setRules(rules.filter((_, j) => i !== j))}
                    >
                      移除
                    </button>
                  </div>
                );
              })}
              <datalist id="recipe-contexts">
                {["AlwaysUnlocked", "PlayerInWater", "PlayerHasManyItems", "None"].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </datalist>
              <button
                type="button"
                className="action ghost-outline"
                onClick={() => setRules([...rules, { item: "" }])}
              >
                ＋ 添加解锁条件
              </button>
            </div>
          )}
          <button
            className="action px-0 text-xs"
            type="button"
            aria-expanded={preview}
            onClick={() => setPreview(!preview)}
          >
            <Code2 size={16} />
            JSON 预览
            <ChevronRight size={14} className={preview ? "rotate-90" : ""} />
          </button>
          {preview && (
            <pre className="overflow-auto rounded-lg bg-zinc-950 p-3 text-xs text-emerald-200">
              {JSON.stringify(
                recipeDocument(
                  recipe,
                  path ? VirtualFileSystem.fromSnapshot(snapshot).readText(path) : template,
                  projectFormatVersion(snapshot),
                ),
                null,
                2,
              )}
            </pre>
          )}
        </div>
        <div className="flex min-h-0 flex-col gap-3 border-ink/8 bg-zinc-950/30 p-4 max-md:border-t md:border-l">
          <div className="flex flex-wrap items-center justify-between gap-1">
            <h3 className="font-medium">
              物品选择{" "}
              <span className="ml-1 text-xs text-zinc-400">点击填入{slotLabel(active)}</span>
            </h3>
            {!path && (
              <VanillaButton
                kind="recipes"
                onDraft={(entry) => {
                  if (dirty && !window.confirm("用原版配方替换当前未保存的草稿？")) return;
                  const source = JSON.stringify(entry.doc);
                  setStationInput("");
                  setStationError("");
                  setRecipe(readRecipe(source));
                  setTemplate(source);
                  setActive(0);
                  setQuery("");
                  setDirty(true);
                  setError("");
                }}
              />
            )}
          </div>
          {assetError && (
            <p className="text-xs text-amber-300">原版贴图暂时不可用，仍可输入物品 ID。</p>
          )}
          <input
            type="search"
            aria-label="搜索或输入物品 ID"
            autoCapitalize="off"
            className="control w-full shrink-0"
            placeholder="搜索物品或输入完整 ID"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setVisibleCount(60);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                const id =
                  search.includes(":") || visible.some((item) => item.id === manual)
                    ? manual
                    : (visible[0]?.id ?? manual);
                if (recipeItemId.test(id)) place(active, id);
              }
            }}
          />
          {recipeItemId.test(manual) && !visible.some((i) => i.id === manual) && (
            <button
              type="button"
              className="flex items-center gap-2 break-all rounded-lg bg-emerald-400/10 p-2 text-left text-xs text-emerald-300"
              onClick={() => place(active, manual)}
            >
              <Plus size={14} className="shrink-0" />
              {manual}
            </button>
          )}
          <div key={search} className="min-h-0 space-y-1 overflow-y-auto max-md:max-h-80">
            {visible.slice(0, visibleCount).map((item, i) => (
              <div key={item.id}>
                {(i === 0 || !!visible[i - 1]?.custom !== !!item.custom) && (
                  <p className="py-2 text-xs text-zinc-500">
                    {item.custom ? "项目物品" : "原版物品与方块"}
                  </p>
                )}
                <button
                  type="button"
                  className="flex w-full items-center gap-2.5 rounded-lg p-2 text-left hover:bg-zinc-800"
                  draggable
                  onDragStart={(e) => e.dataTransfer.setData(dragType, item.id)}
                  onClick={() => place(active, item.id)}
                >
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-zinc-800">
                    {icon(item)}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate">{item.name}</span>
                    <code className="block truncate text-[11px] text-zinc-400">{item.id}</code>
                  </span>
                </button>
              </div>
            ))}
            {visible.length > visibleCount && (
              <button
                type="button"
                className="action w-full"
                onClick={() => setVisibleCount(visibleCount + 60)}
              >
                显示更多 · {visibleCount} / {visible.length}
              </button>
            )}
            {!visible.length && (
              <p className="text-xs text-zinc-400">没有匹配项，可直接输入命名空间和物品 ID。</p>
            )}
          </div>
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-ink/8 p-3">
        {error && (
          <p role="alert" className="mr-auto break-all text-sm text-red-300">
            {error}
          </p>
        )}
        <EditorAI
          kind="recipe"
          path={path}
          detail={
            path
              ? types[kind].label + " · " + recipe.identifier
              : "新建配方 · 输出 " + (recipe.output || output || "未指定")
          }
          disabledReason={aiDirty ? "存在未保存修改，请先保存配方。" : undefined}
          onLeave={() => {
            if (!aiDirty) onClose();
          }}
        />
        <button type="button" className="action" onClick={close}>
          取消
        </button>
        <button
          type="button"
          data-editor-save
          className="action primary"
          onClick={() => {
            try {
              if (stationInput.trim()) {
                setStationError("请先添加标签或清空输入框。");
                return;
              }
              saveRecipe(recipe, path, !!output, template);
              onSaved();
            } catch (err) {
              setError(err instanceof Error ? err.message : String(err));
            }
          }}
        >
          保存配方
        </button>
      </div>
    </Panel>
  );
}
