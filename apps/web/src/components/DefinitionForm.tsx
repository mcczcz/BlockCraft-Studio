import { projectFormatVersion, SHORT_NAME_REGEX, VirtualFileSystem } from "@mc-studio/bedrock";
import { Check } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { useProjectStore } from "../store/projectStore.js";
import { AnalysisNotice } from "./AnalysisNotice.js";
import { Panel } from "./Panel.js";
import { DefinitionTemplates } from "./VanillaPicker.js";
import {
  type DefinitionKind,
  type Row,
  blockInfo,
  blockTemplates,
  lootTemplates,
  newBlock,
  newPool,
  translation,
  withComponents,
} from "./blockLoot.js";
import { newTier, tradeTemplates } from "./trade.js";

export function Field({
  label,
  hint,
  children,
}: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="prop-field block min-w-0 text-sm text-zinc-300" data-field={label}>
      <span className="prop-line grid min-w-0 gap-1.5">
        <span>{label}</span>
        {children}
        {hint && <span className="prop-hint text-xs leading-relaxed text-zinc-400">{hint}</span>}
      </span>
    </label>
  );
}

// 受控输入：键入合法数值时立即写回，不再需要失焦。编辑过程中保留用户输入的原文，
// 只有失焦时才把不合法的内容恢复为当前值，避免打字被打断。
export function NumberField({
  label,
  value,
  onChange,
  min = 0,
  max,
  step = 1,
  hint,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number | "any";
  hint?: string;
}) {
  const [text, setText] = useState(() => String(value));
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (!focused) setText(String(value));
  }, [value, focused]);
  return (
    <Field label={label} hint={hint}>
      <input
        className="control w-full"
        type="number"
        min={min}
        max={max}
        step={step}
        value={text}
        onChange={(e) => {
          const input = e.currentTarget;
          setText(input.value);
          if (input.value.trim() && input.validity.valid && input.valueAsNumber !== value)
            onChange(input.valueAsNumber);
        }}
        onFocus={() => setFocused(true)}
        onBlur={(e) => {
          const input = e.currentTarget;
          setFocused(false);
          if (!input.value.trim() || !input.validity.valid) setText(String(value));
          else if (input.valueAsNumber !== value) onChange(input.valueAsNumber);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
      />
    </Field>
  );
}

export function CreateDefinition({
  kind,
  bind,
  onClose,
  onCreated,
}: {
  kind: DefinitionKind | "trading";
  bind?: { path: string; doc: Row };
  onClose: () => void;
  onCreated: (path: string, mode?: "gui" | "code") => void;
}) {
  const snapshot = useProjectStore((s) => s.snapshot);
  const namespace = useProjectStore((s) => s.namespace);
  const applySnapshot = useProjectStore((s) => s.applySnapshot);
  const references = useProjectStore((s) => s.references);
  const ready = useProjectStore((s) => s.analysisStatus === "ready");
  const block = kind === "blocks";
  const trading = kind === "trading";
  const label = block ? "方块" : trading ? "交易表" : "战利品表";
  const templates = block ? blockTemplates : trading ? tradeTemplates : lootTemplates;
  const sourceId = bind && blockInfo(bind.doc).identifier;
  const [input, setInput] = useState(
    bind ? bind.path.replace(/^BP\/blocks\//i, "blocks/").replace(/\.json$/i, "") : "",
  );
  const [zh, setZh] = useState("");
  const [en, setEn] = useState("");
  const [template, setTemplate] = useState(0);
  const name = input.trim().replace(/\.json$/i, "");
  const path = "BP/" + kind + "/" + name + ".json";
  const id = namespace + ":" + name;
  const valid = block ? SHORT_NAME_REGEX.test(name) : /^[a-z0-9_-]+(\/[a-z0-9_-]+)*$/.test(name);
  const duplicate =
    snapshot.files[path] ||
    (block &&
      Array.from(references.nodes.values()).some(
        (n) => n.kind === "block" && n.path && n.id === id,
      ));
  function create() {
    if (!valid || duplicate || (block && !ready)) return;
    const vfs = VirtualFileSystem.fromSnapshot(snapshot);
    if (block) {
      const doc = newBlock(id, template, projectFormatVersion(snapshot));
      vfs.writeJson(path, doc);
      for (const [locale, value] of [
        ["zh_CN", zh.trim() || name],
        ["en_US", en.trim() || zh.trim() || name],
      ] as const) {
        const lang = translation(snapshot, locale, blockInfo(doc).key);
        vfs.writeText(lang.path, lang.set(value));
      }
    } else if (trading) {
      vfs.writeJson(path, { tiers: template === 2 ? [] : [newTier(template === 1)] });
    } else {
      vfs.writeJson(path, { pools: template === 2 ? [] : [newPool(sourceId, template === 1)] });
      if (bind)
        vfs.writeJson(bind.path, withComponents(bind.doc, { "minecraft:loot": path.slice(3) }));
    }
    applySnapshot(vfs.toSnapshot());
    onCreated(path);
  }
  return (
    <Panel layout="picker" title={bind ? "新建并绑定战利品表" : "新建" + label} onClose={onClose}>
      <form
        className="space-y-5 p-4 sm:p-6"
        onSubmit={(e) => {
          e.preventDefault();
          create();
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-medium">选择模板</h3>
          {!bind && <DefinitionTemplates kind={kind} onOpen={onCreated} />}
        </div>
        <div className="grid gap-2 sm:grid-cols-3">
          {templates.map((tpl, index) => (
            <button
              key={tpl.label}
              type="button"
              aria-pressed={template === index}
              onClick={() => setTemplate(index)}
              className={
                "relative rounded-xl border p-4 text-left " +
                (template === index
                  ? "border-emerald-400/60 bg-emerald-400/10"
                  : "border-ink/10 hover:border-ink/25")
              }
            >
              {template === index && (
                <Check size={16} className="absolute right-3 top-3 text-emerald-300" />
              )}
              <strong className="block font-medium">{tpl.label}</strong>
              <span className="mt-1 block text-xs text-zinc-400">{tpl.hint}</span>
            </button>
          ))}
        </div>
        {bind && (
          <p className="break-all text-sm text-emerald-300">
            创建后绑定到 {sourceId}，原战利品表文件会保留。
          </p>
        )}
        <Field label={block ? "方块 ID" : label + "文件名"}>
          <input
            className="control"
            required
            autoCapitalize="off"
            spellCheck={false}
            placeholder={
              block ? "ruby_block" : trading ? "economy_trades/baker" : "blocks/ruby_block"
            }
            value={input}
            onChange={(e) => setInput(e.target.value)}
          />
        </Field>
        <p className="break-all text-xs text-zinc-400">
          {valid
            ? (block ? id + " · " : "") + path
            : block
              ? "以小写字母开头，可包含小写字母、数字和下划线，最多 64 个字符。"
              : "可使用小写字母、数字、下划线和短横线，用 / 分隔子目录。"}
        </p>
        {block && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="中文显示名">
              <input
                className="control"
                placeholder={name}
                value={zh}
                onChange={(e) => setZh(e.target.value)}
              />
            </Field>
            <Field label="英文显示名">
              <input
                className="control"
                placeholder="留空则使用中文名"
                value={en}
                onChange={(e) => setEn(e.target.value)}
              />
            </Field>
          </div>
        )}
        {duplicate && (
          <p role="alert" className="text-sm text-red-300">
            文件名或标识符已被占用，请更换。
          </p>
        )}
        <div className="flex justify-end gap-2 border-t border-ink/8 pt-4">
          <button type="button" className="action" onClick={onClose}>
            取消
          </button>
          {block && !ready && <AnalysisNotice />}
          <button
            type="submit"
            className="action primary"
            disabled={!valid || !!duplicate || (block && !ready)}
          >
            {bind ? "创建并绑定" : "创建并编辑"}
          </button>
        </div>
      </form>
    </Panel>
  );
}
