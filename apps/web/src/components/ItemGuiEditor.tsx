import {
  VirtualFileSystem,
  listRegisteredItems,
  type BedrockComponentSpec,
  COMPONENT_CATEGORY_LABELS,
  type ComponentCategory,
  type ComponentFieldSpec,
  ITEM_COMPONENT_CATALOG,
  type ItemMenuCategory,
  getItemComponentSpec,
  type parseItemDocument,
} from "@mc-studio/bedrock";
import { Check, ChevronDown, Code2, Grid3X3, Info, Plus, Search, Trash2 } from "lucide-react";
import { useState } from "react";
import { digest } from "./ComponentCard.js";
import { EditorScroll } from "./editorTabs.js";
import { useProjectStore } from "../store/projectStore.js";

import { Panel } from "./Panel.js";
import { ItemPreview } from "./ItemPreview.js";
import { TextureButton } from "./TexturePanel.js";
import { RecipeEditor } from "./RecipeEditor.js";
import { ItemChoices, ItemRules } from "./ItemRules.js";

interface ItemGuiEditorProps {
  parsed: ReturnType<typeof parseItemDocument>;
  filePath: string;
  onSwitchToCode: () => void;
  onReferences: () => void;
}

const MENU_CATEGORY_OPTIONS: Array<{ value: ItemMenuCategory; label: string }> = [
  { value: "equipment", label: "装备（武器 / 护甲 / 工具）" },
  { value: "items", label: "物品（杂项 / 消耗品）" },
  { value: "nature", label: "自然（食物 / 植物 / 矿物）" },
  { value: "construction", label: "建筑（建材）" },
  { value: "none", label: "不在创造栏显示" },
];

const CATEGORY_FILTER_LIST: Array<{ id: "all" | ComponentCategory; label: string }> = [
  { id: "all", label: "全部" },
  ...(Object.entries(COMPONENT_CATEGORY_LABELS) as Array<[ComponentCategory, string]>).map(
    ([id, label]) => ({ id, label }),
  ),
];

const COMMON_COMPONENTS = new Set([
  "minecraft:max_stack_size",
  "minecraft:damage",
  "minecraft:durability",
  "minecraft:wearable",
  "minecraft:food",
]);

function matchesComponent(id: string, query: string) {
  const q = query.trim().toLowerCase();
  if (!q || id.toLowerCase().includes(q)) return true;
  const spec = getItemComponentSpec(id);
  return spec && (
    spec.label.toLowerCase().includes(q) ||
    spec.summary.toLowerCase().includes(q) ||
    spec.fields.some((f) => f.label.toLowerCase().includes(q) || f.key.toLowerCase().includes(q))
  );
}

function readFieldValue(spec: BedrockComponentSpec, rawValue: unknown, field: ComponentFieldSpec) {
  if (field.type === "icons") return rawValue;
  if (rawValue && typeof rawValue === "object") {
    const data = rawValue as Record<string, unknown>;
    if (field.key === "launch_power_scale") return data.launch_power_scale ?? data.launch_power;
    return data[spec.valueMode === "primitive" ? "value" : field.key] ?? field.fallback;
  }
  if (
    spec.valueMode === "primitive" ||
    spec.id === "minecraft:fuel" ||
    spec.id === "minecraft:display_name"
  )
    return rawValue;
  return field.fallback;
}

function writeFieldValue(
  spec: BedrockComponentSpec,
  rawValue: unknown,
  field: ComponentFieldSpec,
  nextFieldValue: unknown,
): unknown {
  if (field.type === "icons") return nextFieldValue;
  const isObject = rawValue && typeof rawValue === "object" && !Array.isArray(rawValue);
  if (spec.valueMode === "primitive")
    return isObject ? { ...(rawValue as object), value: nextFieldValue } : nextFieldValue;
  if (spec.id === "minecraft:fuel" && typeof rawValue === "number") return nextFieldValue;
  const base = { ...((isObject ? rawValue : spec.defaultValue) as Record<string, unknown>) };
  if (field.key === "launch_power_scale") delete base.launch_power;
  if (
    nextFieldValue === undefined ||
    (nextFieldValue === "" &&
      [
        "using_converts_to",
        "start_sound",
        "attack_hit",
        "attack_miss",
        "attack_critical_hit",
      ].includes(field.key)) ||
    (Array.isArray(nextFieldValue) &&
      !nextFieldValue.length &&
      ["use_on", "dispense_on", "plant_at", "allowed_items", "banned_items"].includes(field.key))
  )
    delete base[field.key];
  else base[field.key] = nextFieldValue;
  return base;
}

const SCALAR_TYPES = new Set(["integer", "number", "string", "enum", "boolean"]);
const INLINE_CARD_TYPES = new Set(["integer", "number", "enum", "boolean"]);
const WIDE_FIELD_TYPES = new Set([
  "rules",
  "icons",
  "item",
  "block",
  "entity",
  "conditions",
  "interaction",
  "textColor",
  "color",
]);

function computeFieldSpans(fields: readonly ComponentFieldSpec[]): Array<1 | 2> {
  const baseWide = fields.map((field, index) => {
    if (WIDE_FIELD_TYPES.has(field.type)) return true;
    if (field.type === "range") {
      const prevRange = fields[index - 1]?.type === "range";
      const nextRange = fields[index + 1]?.type === "range";
      return !prevRange && !nextRange;
    }
    return false;
  });
  const spans: Array<1 | 2> = [];
  let col: 0 | 1 = 0;
  for (let i = 0; i < fields.length; i++) {
    if (baseWide[i]) {
      spans.push(2);
      col = 0;
      continue;
    }
    if (fields[i]?.type === "boolean" && col === 0 && (i === fields.length - 1 || baseWide[i + 1])) {
      spans.push(2);
      col = 0;
      continue;
    }
    spans.push(1);
    col = col === 0 ? 1 : 0;
  }
  return spans;
}

function SwitchControl({
  id,
  checked,
  onToggle,
}: { id: string; checked: boolean; onToggle: () => void }) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={onToggle}
      className={`inline-flex shrink-0 items-center gap-2 rounded-full border px-2 py-1 text-[13px] font-medium transition-colors ${
        checked
          ? "border-emerald-500/40 bg-emerald-500/12 text-emerald-300"
          : "border-ink/10 bg-ink/[0.03] text-zinc-400 hover:border-ink/18"
      }`}
    >
      <span
        aria-hidden="true"
        className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${
          checked ? "bg-emerald-500" : "bg-ink/20"
        }`}
      >
        <span
          className={`h-3 w-3 rounded-full bg-white shadow-xs transition-transform ${
            checked ? "translate-x-3.5" : "translate-x-0.5"
          }`}
        />
      </span>
      <span className="pr-1">{checked ? "已开启" : "已关闭"}</span>
    </button>
  );
}

function NumberControl({
  id,
  field,
  value,
  onChange,
  className = "w-full",
}: {
  id: string;
  field: ComponentFieldSpec;
  value: unknown;
  onChange: (num: number) => void;
  className?: string;
}) {
  return (
    <div className={`relative ${className}`}>
      <input
        id={id}
        type="number"
        inputMode={field.type === "integer" ? "numeric" : "decimal"}
        onFocus={(e) => e.target.select()}
        min={field.min}
        max={field.max}
        step={field.step ?? (field.type === "integer" ? 1 : 0.1)}
        className={`control w-full tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none ${
          field.unit ? "pr-9" : ""
        }`}
        value={typeof value === "number" ? value : ""}
        onChange={(e) => {
          const num = e.target.valueAsNumber;
          if (Number.isNaN(num)) return;
          onChange(num);
        }}
      />
      {field.unit && (
        <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-[13px] text-zinc-400">
          {field.unit}
        </span>
      )}
    </div>
  );
}

export function ItemGuiEditor({
  parsed,
  filePath,
  onSwitchToCode,
  onReferences,
}: ItemGuiEditorProps) {
  const links = useProjectStore((s) => s.references.byPath.get(filePath)?.[0]?.incoming) ?? [];
  const setItemComponentValue = useProjectStore((s) => s.setItemComponentValue);
  const deleteItemComponent = useProjectStore((s) => s.deleteItemComponent);
  const patchItemMeta = useProjectStore((s) => s.patchItemMeta);
  const snapshot = useProjectStore((s) => s.snapshot);
  const namespace = useProjectStore((s) => s.namespace);
  const validation = useProjectStore((s) => s.validation);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [recipeOpen, setRecipeOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [attachedQuery, setAttachedQuery] = useState("");
  const [attachedCategory, setAttachedCategory] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState<"all" | ComponentCategory>("all");

  const [pendingRemoval, setPendingRemoval] = useState<string | null>(null);
  const [openInfo, setOpenInfo] = useState<Record<string, boolean>>({});
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  if (!parsed.ok) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="max-w-md break-all text-sm text-red-400">{parsed.error}</p>
        <button
          type="button"
          onClick={onSwitchToCode}
          className="flex items-center gap-1.5 rounded bg-zinc-800 px-3 py-1.5 text-[13px] hover:bg-zinc-700"
        >
          <Code2 className="h-3.5 w-3.5" />
          切换到代码视图修复
        </button>
      </div>
    );
  }

  const { doc } = parsed;
  const item = listRegisteredItems(VirtualFileSystem.fromSnapshot(snapshot), filePath)[0];
  const recipeCount = new Set(links.filter((l) => l.role === "配方产物").map((l) => l.from)).size;
  const uses = new Set(links.filter((l) => l.role !== "配方产物").map((l) => l.from)).size;
  const attachedIds = Object.keys(doc.components);
  const attachedSet = new Set(attachedIds);
  const componentIssues = validation.issues.filter(
    (issue) => issue.path === filePath && issue.pointer?.startsWith("/minecraft:item/components/"),
  );

  const filteredCatalog = ITEM_COMPONENT_CATALOG.filter(
    (spec) => (categoryFilter === "all" || spec.category === categoryFilter) &&
      matchesComponent(spec.id, searchQuery),
  );
  const categories = new Set(attachedIds.map((id) => getItemComponentSpec(id)?.category ?? "other"));
  const filtering = attachedQuery !== "" || attachedCategory !== "all";
  const visibleIds = attachedIds.filter((id) =>
    (attachedCategory === "all" || (getItemComponentSpec(id)?.category ?? "other") === attachedCategory) &&
    matchesComponent(id, attachedQuery),
  );

  function clearFilters() {
    setAttachedQuery("");
    setAttachedCategory("all");
  }

  function handleAddComponent(spec: BedrockComponentSpec) {
    setItemComponentValue(
      filePath,
      spec.id,
      spec.id === "minecraft:tags"
        ? { tags: [namespace + ":material"] }
        : structuredClone(spec.defaultValue),
    );
    clearFilters();
    setCollapsed((prev) => ({ ...prev, [spec.id]: false }));
    setPickerOpen(false);
  }

  return (
    <EditorScroll path={filePath}>
      <div className="page editor-grid">
        <div className="editor-aux min-w-0 space-y-3">
          {item && <ItemPreview item={item} />}
          <section className="surface space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">基本信息</h2>
              <span className="chip font-mono" title="当前文件的 format_version">格式 {doc.formatVersion}</span>
            </div>
            <TextureButton itemPath={filePath} />
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                className="action ghost-outline min-h-8 px-2 text-[13px] text-emerald-300"
                title={`引用关系 · ${recipeCount} 份产出配方 · ${uses} 处用途`}
                onClick={onReferences}
              >
                引用 · {recipeCount}/{uses}
              </button>
              <button
                type="button"
                className="action ghost-outline min-h-8 px-2 text-[13px]"
                onClick={() => setRecipeOpen(true)}
              >
                <Grid3X3 size={14} />
                {recipeCount ? `${recipeCount} 配方 · 新建` : "新建配方"}
              </button>
            </div>
            {recipeOpen && (
              <RecipeEditor
                output={doc.identifier}
                onClose={() => setRecipeOpen(false)}
                onSaved={() => setRecipeOpen(false)}
              />
            )}
            <div className="grid min-w-0 grid-cols-1 gap-2.5 md:grid-cols-3 lg:grid-cols-1">
              <div className="grid gap-1">
                <label className="text-[13px] font-medium text-zinc-300" data-field="中文显示名" htmlFor="meta-zh">
                  中文显示名
                </label>
                <input
                  id="meta-zh"
                  type="text"
                  className="control w-full"
                  value={doc.displayNameZh}
                  onChange={(e) => patchItemMeta(filePath, { displayNameZh: e.target.value })}
                  placeholder="例如：红宝石剑"
                />
              </div>

              <div className="grid gap-1">
                <label className="text-[13px] font-medium text-zinc-300" data-field="英文显示名" htmlFor="meta-en">
                  英文显示名
                </label>
                <input
                  id="meta-en"
                  type="text"
                  className="control w-full"
                  value={doc.displayNameEn}
                  onChange={(e) => patchItemMeta(filePath, { displayNameEn: e.target.value })}
                  placeholder="e.g. Ruby Sword"
                />
              </div>

              <div className="grid gap-1">
                <label className="text-[13px] font-medium text-zinc-300" data-field="创造栏分类" htmlFor="meta-cat">
                  创造栏分类
                </label>
                <select
                  id="meta-cat"
                  className="control w-full"
                  value={doc.menuCategory}
                  onChange={(e) =>
                    patchItemMeta(filePath, { menuCategory: e.target.value as ItemMenuCategory })
                  }
                >
                  {MENU_CATEGORY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </section>
        </div>
        <section className="surface">
          <ItemChoices />
          <div className="mb-3 flex items-center gap-2">
            <h2 className="whitespace-nowrap text-base font-semibold">物品组件</h2>
            <span className="chip text-[13px]">{filtering ? visibleIds.length + " / " : ""}{attachedIds.length}</span>
            <button
              type="button"
              onClick={() => setPickerOpen(true)}
              className="action primary ml-auto px-2 text-[13px]"
            >
              <Plus size={16} />
              添加组件
            </button>
          </div>
          {(attachedIds.length >= 5 || filtering) && (
            <div className="mb-3 flex items-center gap-2">
              <div className="relative min-w-0 flex-1">
                <Search size={15} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-zinc-400" />
                <input
                  type="search"
                  aria-label="搜索已添加组件"
                  placeholder="搜索组件或 ID"
                  className="control w-full pl-9"
                  value={attachedQuery}
                  onChange={(e) => setAttachedQuery(e.target.value)}
                />
              </div>
              <select
                className="control max-w-[43%]"
                aria-label="已添加组件分类"
                value={attachedCategory}
                onChange={(e) => setAttachedCategory(e.target.value)}
              >
                <option value="all">全部分类</option>
                {CATEGORY_FILTER_LIST.map(({ id, label }) =>
                  id !== "all" && categories.has(id) && <option key={id} value={id}>{label}</option>
                )}
                {categories.has("other") && <option value="other">其他</option>}
              </select>
            </div>
          )}
          {attachedIds.length === 0 ? (
            <p className="py-6 text-zinc-400">还没有组件，点击「添加组件」开始配置。</p>
          ) : !visibleIds.length && (
            <div className="py-4 text-center text-sm text-zinc-300">
              没有匹配的组件
              <button type="button" className="action text-emerald-300" onClick={clearFilters}>
                清除筛选
              </button>
            </div>
          )}
          <div className="divide-y divide-ink/8 border-t border-ink/8">
            {visibleIds.map((componentId) => {
              const spec = getItemComponentSpec(componentId);
              const inline = spec?.fields.length === 1 && INLINE_CARD_TYPES.has(spec.fields[0]!.type);
              const isCollapsed = collapsed[componentId] ?? (!inline && !COMMON_COMPONENTS.has(componentId));
              const toggle = () => setCollapsed((prev) => ({ ...prev, [componentId]: !isCollapsed }));
              const rawValue = doc.components[componentId];
              const pointer =
                "/minecraft:item/components/" + componentId.replace(/~/g, "~0").replace(/\//g, "~1");
              const feedback = componentIssues
                .filter(
                  (issue) => issue.pointer === pointer || issue.pointer?.startsWith(pointer + "/"),
                )
                .map((issue, index) => (
                  <p
                    key={index}
                    className={
                      "rounded-lg border px-3 py-2 text-[13px] leading-relaxed [overflow-wrap:anywhere] " +
                      (issue.severity === "error"
                        ? "border-red-400/25 bg-red-400/5 text-red-300"
                        : "border-amber-400/25 bg-amber-400/5 text-amber-300")
                    }
                  >
                    <strong>{issue.severity === "error" ? "错误" : "提示"}</strong> · {issue.message}
                  </p>
                ));
              const remove = (
                <button
                  type="button"
                  onClick={() => setPendingRemoval(componentId)}
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-red-500/10 hover:text-red-300"
                  aria-label={"移除" + (spec?.label ?? componentId)}
                  title={"移除" + (spec?.label ?? componentId)}
                >
                  <Trash2 size={15} />
                </button>
              );

              if (!spec) {
                const unknownTitle =
                  componentId === "minecraft:icon"
                    ? "物品图标"
                    : componentId === "minecraft:display_name"
                      ? "名称引用"
                      : componentId;
                return (
                  <div
                    key={componentId}
                    data-component={componentId}
                    data-outline={unknownTitle}
                    className="min-w-0 py-1"
                  >
                    <div
                      className={`flex items-center gap-2 px-1 py-1.5 ${
                        isCollapsed ? "" : "border-b border-ink/7"
                      }`}
                    >
                      <button
                        type="button"
                        data-expand aria-expanded={!isCollapsed}
                        onClick={toggle}
                        className="flex min-w-0 flex-1 items-center gap-2 text-left"
                      >
                        <ChevronDown
                          size={15}
                          className={`shrink-0 text-zinc-400 transition-transform ${
                            isCollapsed ? "-rotate-90" : ""
                          }`}
                        />
                        <div className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium text-zinc-100">
                            {unknownTitle}
                          </span>
                          {unknownTitle !== componentId && (
                            <code className="block truncate font-mono text-[13px] text-zinc-400">
                              {componentId}
                            </code>
                          )}
                        </div>
                      </button>
                      {remove}
                    </div>
                    {!!feedback.length && <div className="space-y-2 px-1 py-2">{feedback}</div>}
                    {!isCollapsed && (
                      <div className="space-y-2.5 p-3.5">
                        <pre className="overflow-auto rounded-lg bg-zinc-950 p-3 text-[13px]">
                          {JSON.stringify(rawValue, null, 2)}
                        </pre>
                        <button
                          type="button"
                          className="action ghost-outline min-h-8 text-[13px] text-emerald-300"
                          onClick={onSwitchToCode}
                        >
                          <Code2 size={14} />在 JSON 中编辑
                        </button>
                      </div>
                    )}
                  </div>
                );
              }

              const infoVisible = !!openInfo[componentId];
              const infoButton = (
                <button
                  type="button"
                  aria-expanded={infoVisible}
                  aria-label={"查看" + spec.label + "说明"}
                  title="组件说明"
                  onClick={() =>
                    setOpenInfo((prev) => ({ ...prev, [componentId]: !prev[componentId] }))
                  }
                  className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors ${
                    infoVisible
                      ? "bg-emerald-500/12 text-emerald-300"
                      : "text-zinc-400 hover:bg-ink/7 hover:text-zinc-100"
                  }`}
                >
                  <Info size={15} />
                </button>
              );

              const infoPanel = infoVisible && (
                <div className="space-y-1 border-t border-ink/7 px-1 py-1.5 text-[13px] leading-relaxed text-zinc-300">
                  <p className="text-zinc-300">{spec.summary}</p>
                  {spec.fields.map((field) => (
                    <p key={field.key}>
                      <span className="font-medium text-zinc-300">{field.label}</span> ·{" "}
                      {field.description}
                    </p>
                  ))}
                </div>
              );

              const updateField = (field: ComponentFieldSpec, next: unknown) =>
                setItemComponentValue(
                  filePath,
                  componentId,
                  writeFieldValue(spec, rawValue, field, next),
                );

              const singleField = spec.fields.length === 1 ? spec.fields[0] : undefined;
              const isInlineCard = inline;

              let inlineControl;
              if (isInlineCard && singleField && !isCollapsed) {
                const val = readFieldValue(spec, rawValue, singleField);
                const inputId = componentId + "-" + singleField.key;
                inlineControl = (
                  <div className="order-last flex w-full items-center sm:order-none sm:w-auto">
                    <label className="sr-only" htmlFor={inputId}>{spec.label}</label>
                    {singleField.type === "boolean" && (
                      <SwitchControl
                        id={inputId}
                        checked={Boolean(val)}
                        onToggle={() => updateField(singleField, !val)}
                      />
                    )}
                    {(singleField.type === "integer" || singleField.type === "number") && (
                      <NumberControl
                        id={inputId}
                        field={singleField}
                        value={val}
                        className="w-full sm:w-36"
                        onChange={(num) => updateField(singleField, num)}
                      />
                    )}
                    {singleField.type === "enum" && (
                      <select
                        id={inputId}
                        className="control min-w-0 flex-1 sm:w-48 sm:flex-none"
                        value={typeof val === "string" ? val : ""}
                        onChange={(e) => updateField(singleField, e.target.value)}
                      >
                        {!singleField.options?.some((opt) => opt.value === val) && (
                          <option disabled value={typeof val === "string" ? val : ""}>
                            {typeof val === "string" && val ? val : "请选择"}
                          </option>
                        )}
                        {singleField.options?.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                );
              }

              const fieldSpans = computeFieldSpans(spec.fields);

              return (
                <div
                  key={componentId}
                  data-component={componentId}
                  data-outline={spec.label}
                  data-keywords={spec.fields.map((f) => `${f.label} ${f.key}`).join(" ")}
                  data-detail={digest(rawValue).slice(0, 48)}
                  className="min-w-0 py-1"
                >
                  <div className="flex flex-wrap items-center gap-2 px-1 py-1.5">
                    <button
                      type="button"
                      data-expand aria-expanded={!isCollapsed}
                      onClick={toggle}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left"
                    >
                      <ChevronDown
                        size={15}
                        className={`shrink-0 text-zinc-400 transition-transform ${
                          isCollapsed ? "-rotate-90" : ""
                        }`}
                      />
                      <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        <span className="text-sm font-semibold text-zinc-100">{spec.label}</span>
                        <code className="truncate font-mono text-[13px] text-zinc-400">
                          {spec.id}
                        </code>
                      </div>
                    </button>
                    {inlineControl}
                    <div className="flex shrink-0 items-center gap-0.5">
                      {infoButton}
                      {remove}
                    </div>
                  </div>
                  {infoPanel}
                  {!!feedback.length && <div className="space-y-2 px-1 py-2">{feedback}</div>}
                  {!isCollapsed && !isInlineCard && (
                    <div className="px-1 pt-1.5 pb-3">
                      {singleField ? (
                        (() => {
                          const val = readFieldValue(spec, rawValue, singleField);
                          const inputId = componentId + "-" + singleField.key;
                          if (singleField.type === "icons") {
                            return (
                              <ItemRules
                                field={singleField}
                                namespace={namespace}
                                value={val}
                                change={(next) => updateField(singleField, next)}
                              />
                            );
                          }
                          if (singleField.type === "string") {
                            return (
                              <label
                                htmlFor={inputId}
                                className="grid gap-1.5 text-[13px] font-medium text-zinc-300"
                              >
                                {singleField.label}
                                <input
                                  id={inputId}
                                  type="text"
                                  placeholder={singleField.placeholder}
                                  className="control w-full"
                                  value={typeof val === "string" ? val : ""}
                                  onChange={(e) => updateField(singleField, e.target.value)}
                                />
                              </label>
                            );
                          }
                          return (
                            <div className="grid gap-1.5">
                              <span className="text-[13px] font-medium text-zinc-300">
                                {singleField.label}
                              </span>
                              <ItemRules
                                field={singleField}
                                namespace={namespace}
                                value={val}
                                change={(next) => updateField(singleField, next)}
                              />
                            </div>
                          );
                        })()
                      ) : (
                        <div className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2">
                          {spec.fields.map((field, index) => {
                            const val = readFieldValue(spec, rawValue, field);
                            const inputId = componentId + "-" + field.key;
                            const spanClass = fieldSpans[index] === 2 ? "sm:col-span-2" : "";

                            if (!SCALAR_TYPES.has(field.type)) {
                              return (
                                <div key={field.key} data-field={field.label} data-keywords={field.key} className={`grid min-w-0 gap-1.5 ${spanClass}`}>
                                  <span className="text-[13px] font-medium text-zinc-300">
                                    {field.label}
                                  </span>
                                  <ItemRules
                                    field={field}
                                    namespace={namespace}
                                    value={val}
                                    change={(next) => updateField(field, next)}
                                  />
                                </div>
                              );
                            }

                            if (field.type === "boolean") {
                              return (
                                <div
                                  key={field.key}
                                  data-field={field.label}
                                  data-keywords={field.key}
                                  className={`flex min-h-9 items-center justify-between gap-3 self-end rounded-lg border border-ink/8 bg-zinc-950/45 px-3 py-1 ${spanClass}`}
                                >
                                  <label
                                    htmlFor={inputId}
                                    className="min-w-0 truncate text-sm text-zinc-300"
                                  >
                                    {field.label}
                                  </label>
                                  <SwitchControl
                                    id={inputId}
                                    checked={Boolean(val)}
                                    onToggle={() => updateField(field, !val)}
                                  />
                                </div>
                              );
                            }

                            return (
                              <div key={field.key} data-field={field.label} data-keywords={field.key} className={`grid min-w-0 gap-1.5 ${spanClass}`}>
                                <label
                                  htmlFor={inputId}
                                  className="truncate text-[13px] font-medium text-zinc-300"
                                >
                                  {field.label}
                                </label>
                                {componentId === "minecraft:food" && field.key === "saturation_modifier" && typeof val === "string" ? (
                                  <select id={inputId} className="control w-full" value={val}
                                    onChange={(e) => updateField(field, e.target.value)}>
                                    {[...new Set(["poor", "low", "normal", "good", "supernatural", val])].map((level) => (
                                      <option key={level} value={level}>{level}</option>
                                    ))}
                                  </select>
                                ) : (field.type === "integer" || field.type === "number") && (
                                  <NumberControl
                                    id={inputId}
                                    field={field}
                                    value={val}
                                    onChange={(num) => updateField(field, num)}
                                  />
                                )}
                                {field.type === "string" && (
                                  <input
                                    id={inputId}
                                    type="text"
                                    placeholder={field.placeholder}
                                    className="control w-full"
                                    value={typeof val === "string" ? val : ""}
                                    onChange={(e) => updateField(field, e.target.value)}
                                  />
                                )}
                                {field.type === "enum" && (
                                  <select
                                    id={inputId}
                                    className="control w-full"
                                    value={typeof val === "string" ? val : ""}
                                    onChange={(e) => updateField(field, e.target.value)}
                                  >
                                    {!field.options?.some((opt) => opt.value === val) && (
                                      <option disabled value={typeof val === "string" ? val : ""}>
                                        {typeof val === "string" && val ? val : "请选择"}
                                      </option>
                                    )}
                                    {field.options?.map((opt) => (
                                      <option key={opt.value} value={opt.value}>
                                        {opt.label}
                                      </option>
                                    ))}
                                  </select>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>
      {pendingRemoval && (
        <Panel layout="confirm" title="移除组件" onClose={() => setPendingRemoval(null)}>
          <div className="space-y-5 p-5">
            <p className="break-all">
              确定移除「{getItemComponentSpec(pendingRemoval)?.label ?? pendingRemoval}」吗？
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" className="action" onClick={() => setPendingRemoval(null)}>
                取消
              </button>
              <button
                type="button"
                className="action bg-red-600 text-[#fff] hover:bg-red-500 hover:text-[#fff]"
                onClick={() => {
                  deleteItemComponent(filePath, pendingRemoval);
                  if (visibleIds.length === 1) clearFilters();
                  setPendingRemoval(null);
                }}
              >
                移除组件
              </button>
            </div>
          </div>
        </Panel>
      )}
      {pickerOpen && (
        <Panel
          layout="picker"
          title={`添加组件 · ${filteredCatalog.length} / ${ITEM_COMPONENT_CATALOG.length}`}
          onClose={() => setPickerOpen(false)}
        >
          <div className="flex shrink-0 flex-wrap gap-2 border-b border-ink/8 p-3 sm:p-4">
            <div className="relative min-w-0 flex-1 md:basis-full">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-zinc-400"
                size={16}
              />
              <input
                type="search"
                aria-label="搜索组件"
                placeholder="名称、用途或 ID"
                className="control w-full pl-9"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
            <select
              aria-label="组件分类"
              className="control max-w-[45%] md:hidden"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as ComponentCategory | "all")}
            >
              {CATEGORY_FILTER_LIST.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
            <div className="hidden flex-wrap gap-1 md:flex">
              {CATEGORY_FILTER_LIST.map((cat) => (
                <button
                  type="button"
                  className="action px-2"
                  key={cat.id}
                  aria-pressed={categoryFilter === cat.id}
                  onClick={() => setCategoryFilter(cat.id)}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>
          <div className="grid min-h-0 flex-1 content-start grid-cols-1 gap-2.5 overflow-y-auto p-4 sm:grid-cols-2">
            {filteredCatalog.map((spec) => {
              const alreadyAdded = attachedSet.has(spec.id);
              return (
                <div
                  key={spec.id}
                  className="flex flex-col justify-between rounded-lg border border-ink/8 bg-zinc-950/70 p-3"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-zinc-100">{spec.label}</span>
                      <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] text-zinc-400">
                        {COMPONENT_CATEGORY_LABELS[spec.category]}
                      </span>
                    </div>
                    <code className="mt-0.5 block font-mono break-all text-[13px] text-zinc-400">
                      {spec.id}
                    </code>
                    <p className="mt-1.5 text-[13px] leading-relaxed text-zinc-300">{spec.summary}</p>
                  </div>

                  <div className="mt-3 flex justify-end">
                    {alreadyAdded ? (
                      <span className="flex items-center gap-1 rounded bg-zinc-800 px-2.5 py-1 text-[13px] text-emerald-400">
                        <Check className="h-3 w-3" />
                        已添加
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleAddComponent(spec)}
                        className="action primary"
                      >
                        <Plus className="h-3 w-3" />
                        添加此组件
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
            {filteredCatalog.length === 0 && (
              <p className="col-span-full py-8 text-center text-[13px] text-zinc-500">
                没有匹配的组件，试试其他关键词。
              </p>
            )}
          </div>
        </Panel>
      )}
    </EditorScroll>
  );
}
