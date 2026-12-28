import { createContext, useContext, useId, useState, type ReactNode } from "react";
import { Dices, Plus, Trash2 } from "lucide-react";
import { type JSONPath } from "jsonc-parser";
import { AudioPreview } from "./AudioPreview.js";
import { MolangButton } from "./MolangEditor.js";
import { isRow, obj, str, type Row } from "./blockLoot.js";
import { field, type FieldSpec, type Suggestions } from "./packFields.js";
import { RowActions } from "./DefinitionControls.js";

type Tools = {
  choices: (type: Suggestions, path: JSONPath) => string[];
  audio: { name: string; path: string }[];
  update: (path: JSONPath, value: unknown) => void;
};
const Editor = createContext<Tools>(null!);
type NodeProps = { value: unknown; spec: FieldSpec; path: JSONPath };
const types: Record<string, unknown> = {
  文本: "",
  数字: 0,
  开关: false,
  对象: {},
  数组: [],
  空值: null,
};
const shape = (v: unknown) => (Array.isArray(v) ? "array" : v === null ? "null" : typeof v);
const custom = (name: string, value: unknown) => field(name, value, { variants: types });

function Suggest({
  type,
  path,
  children,
}: { type?: Suggestions; path: JSONPath; children: (id?: string) => ReactNode }) {
  const { choices } = useContext(Editor);
  const id = useId();
  const [focus, setFocus] = useState(false);
  if (!type) return children();
  return (
    <div
      className="min-w-0 flex-1"
      onFocusCapture={() => setFocus(true)}
      onBlurCapture={() => setFocus(false)}
    >
      {children(id)}
      {focus && (
        <datalist id={id}>
          {choices(type, path).map((v) => (
            <option key={v} value={v} />
          ))}
        </datalist>
      )}
    </div>
  );
}

function Variants({ spec, value, path }: NodeProps) {
  const { update } = useContext(Editor);
  const variants = spec.variants ?? (spec.molang ? { 数值: 0, Molang: "1.0" } : undefined);
  if (!variants) return null;
  const options = Object.entries(variants);
  const current =
    options.find(([, v]) => v === value)?.[0] ??
    options.find(
      ([, v]) =>
        shape(v) === shape(value) &&
        (!isRow(v) || Object.keys(v).every((k) => Object.hasOwn(obj(value), k))),
    )?.[0] ??
    "";
  return (
    <select
      aria-label={spec.label + "形式"}
      className="control max-w-36 text-xs"
      value={current}
      onChange={(e) => {
        let next = variants[e.target.value];
        if (spec.suggest === "audio") {
          if (isRow(next) && typeof value === "string") next = { name: value };
          else if (typeof next === "string" && isRow(value)) next = str(value.name);
        } else if (spec.conditional && isRow(next) && typeof value === "string" && value) {
          next = { [value]: spec.entry?.initial };
        } else if (spec.conditional && isRow(value) && typeof next === "string")
          next = Object.keys(value)[0] ?? next;
        else if (spec.molang && typeof next === "string")
          next = typeof value === "boolean" ? (value ? "1.0" : "0.0") : typeof value === "number" ? String(value) : next;
        else if (spec.molang && typeof next === "number" && Number.isFinite(Number(value)))
          next = Number(value);
        update(path, next);
      }}
    >
      {!current && (
        <option value="" disabled>
          当前格式
        </option>
      )}
      {options.map(([key]) => (
        <option key={key}>{key}</option>
      ))}
    </select>
  );
}

function Scalar({ spec, value, path }: NodeProps) {
  const { update, audio } = useContext(Editor);
  const label = spec.label;
  if (typeof value === "boolean")
    return (
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          aria-label={label}
          checked={value}
          onChange={(e) => update(path, e.target.checked)}
        />
        {value ? "开启" : "关闭"}
      </label>
    );
  if (value === null)
    return (
      <button
        className="action ghost-outline"
        type="button"
        onClick={() => update(path, spec.initial ?? "")}
      >
        空值 · 设置{label}
      </button>
    );
  if (spec.options && typeof value === "string")
    return (
      <select
        className="control w-full"
        aria-label={label}
        value={value}
        onChange={(e) => update(path, e.target.value)}
      >
        {!spec.options.includes(value) && <option>{value}</option>}
        {spec.options.map((x) => (
          <option key={x}>{x}</option>
        ))}
      </select>
    );
  if (typeof value === "number")
    return (
      <input
        type="number"
        className="control w-full"
        aria-label={label}
        step="any"
        key={value}
        defaultValue={value}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
        onBlur={(e) => {
          const input = e.currentTarget;
          if (!Number.isFinite(input.valueAsNumber)) input.value = String(value);
          else if (input.valueAsNumber !== value) update(path, input.valueAsNumber);
        }}
      />
    );
  const text = str(value);
  const clip =
    spec.suggest === "audio"
      ? audio.find((a) => a.name === text || a.path.slice(3) === text)
      : undefined;
  return (
    <div className="min-w-0 space-y-2">
      <div className="flex items-center gap-2">
        {/^#[a-f0-9]{6}$/i.test(text) && (
          <input
            type="color"
            aria-label={label + "选色"}
            className="size-8"
            value={text}
            onChange={(e) => update(path, e.target.value)}
          />
        )}
        <Suggest type={spec.suggest} path={path}>
          {(id) =>
            text.includes("\n") || label === "对话内容" ? (
              <textarea
                aria-label={label}
                className="control w-full"
                rows={3}
                value={text}
                onChange={(e) => update(path, e.target.value)}
              />
            ) : (
              <input
                className="control w-full"
                aria-label={label}
                list={id}
                spellCheck={false}
                value={text}
                onChange={(e) => update(path, e.target.value)}
              />
            )
          }
        </Suggest>
      </div>
      {clip ? (
        <AudioPreview key={clip.path} path={clip.path} />
      ) : (
        spec.suggest === "audio" && (
          <p className="text-xs text-zinc-400">未在 RP/sounds 中找到对应音频。</p>
        )
      )}
    </div>
  );
}

function AddFields({
  spec,
  value,
  path,
  separated,
}: NodeProps & { value: Row; separated?: boolean }) {
  const { update } = useContext(Editor);
  const [name, setName] = useState("");
  const [type, setType] = useState("文本");
  const entries = Object.entries(spec.fields ?? {}).filter(([key]) => !Object.hasOwn(value, key));
  const allowCustom = Boolean(spec.entry || !spec.fields);
  if (!entries.length && !allowCustom) return null;
  const key = name.trim();
  const fullKey = spec.prefix && !key.startsWith(spec.prefix) ? spec.prefix + key : key;
  const taken = Object.hasOwn(value, fullKey);
  return (
    <div className={separated ? "space-y-2 border-t border-ink/7 pt-2.5" : "space-y-2"}>
      {entries.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label={"添加" + spec.label + "字段"}
            value=""
            className="control w-full text-xs"
            onChange={(e) => {
              const k = e.target.value;
              if (k) update([...path, k], spec.fields![k]!.initial);
            }}
          >
            <option value="">
              ＋ 添加{path.at(-1) === "components" ? "组件" : "字段"}（{entries.length}）
            </option>
            {entries.map(([k, child]) => {
              const conflict =
                child.exclusive &&
                Object.keys(value).some(
                  (name) => spec.fields?.[name]?.exclusive === child.exclusive,
                );
              return (
                <option key={k} value={k} disabled={!!conflict}>
                  {child.label} · {k}
                  {conflict ? "（先移除已有" + child.exclusive + "）" : ""}
                </option>
              );
            })}
          </select>
        </div>
      )}
      {allowCustom && (
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!taken && key) {
              update([...path, fullKey], spec.entry ? spec.entry.initial : types[type]);
              setName("");
            }
          }}
        >
          <Suggest type={spec.keySuggestions} path={path}>
            {(id) => (
              <input
                aria-label={spec.label + "新增键名"}
                list={id}
                className="control min-w-0 flex-1"
                placeholder={spec.prefix ? spec.prefix + "…" : "新名称"}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            )}
          </Suggest>
          {!spec.entry && (
            <select
              className="control"
              aria-label="属性类型"
              value={type}
              onChange={(e) => setType(e.target.value)}
            >
              {Object.keys(types).map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          )}
          <button className="action ghost-outline" type="submit" disabled={!key || taken}>
            <Plus size={14} />
            {taken ? "名称已存在" : "添加"}
          </button>
        </form>
      )}
    </div>
  );
}

function ObjectFields({ spec, path, value }: NodeProps & { value: Row }) {
  const { update } = useContext(Editor);
  const [query, setQuery] = useState("");
  const [count, setCount] = useState(32);
  const keys = Object.keys(value);
  const filtered =
    keys.length <= 12 ? keys : keys.filter((k) => k.toLowerCase().includes(query.toLowerCase()));
  return (
    <div className="min-w-0 space-y-3">
      {keys.length > 12 && (
        <input
          className="control w-full"
          type="search"
          placeholder="按名称筛选"
          aria-label={"筛选" + spec.label}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      )}
      {filtered.slice(0, count).map((key) => {
        const fixed = spec.fields && Object.hasOwn(spec.fields, key) ? spec.fields[key] : undefined;
        const child = fixed ?? spec.entry ?? custom(key, value[key]);
        return (
          <Node
            key={key}
            path={[...path, key]}
            value={value[key]}
            spec={child}
            name={key}
            tools={
              <>
                {!fixed && (
                  <Suggest type={spec.keySuggestions} path={path}>
                    {(id) => (
                      <input
                        className="control w-36 max-w-full font-mono text-xs"
                        list={id}
                        aria-label={"重命名 " + key}
                        defaultValue={key}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") e.currentTarget.blur();
                        }}
                        onBlur={(e) => {
                          const next = e.target.value.trim();
                          if (!next || Object.hasOwn(value, next)) {
                            e.target.value = key;
                            return;
                          }
                          update(
                            path,
                            Object.fromEntries(
                              Object.entries(value).map(([k, v]) => [k === key ? next : k, v]),
                            ),
                          );
                        }}
                      />
                    )}
                  </Suggest>
                )}
                {!fixed?.required && (
                  <button
                    type="button"
                    title={"移除 " + key}
                    aria-label={"移除 " + key}
                    className="action danger px-2"
                    onClick={() => update([...path, key], undefined)}
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </>
            }
          />
        );
      })}
      {filtered.length > count && (
        <button type="button" className="action" onClick={() => setCount(count + 32)}>
          再显示 32 项
        </button>
      )}
      <AddFields spec={spec} path={path} value={value} separated={keys.length > 0} />
    </div>
  );
}

function ArrayFields({ spec, value, path }: NodeProps & { value: unknown[] }) {
  const { update } = useContext(Editor);
  const [count, setCount] = useState(32);
  const [type, setType] = useState("文本");
  const fixed =
    spec.axes &&
    value.length > 0 &&
    value.length <= spec.axes.length &&
    value.every((x) => !isRow(x) && !Array.isArray(x));
  if (fixed)
    return (
      <div className="grid grid-cols-2 gap-2 md:grid-cols-[repeat(auto-fit,minmax(7rem,1fr))]">
        {value.map((v, i) => {
          const axis = { ...spec.item, label: spec.axes![i]!, initial: v };
          const keys = [...path, i];
          return (
            <div key={i} className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-1 text-xs text-zinc-400">
                {axis.label}
                {axis.molang && <Variants spec={axis} path={keys} value={v} />}
                {axis.molang && (typeof v === "number" || typeof v === "string") &&
                  <MolangButton value={v} change={(text) => update(keys, text)} />}
              </div>
              <Scalar spec={axis} value={v} path={keys} />
            </div>
          );
        })}
      </div>
    );
  return (
    <div className="min-w-0 space-y-2">
      {value.slice(0, count).map((item, index) => (
        <Node
          key={index}
          value={item}
          path={[...path, index]}
          spec={spec.item ?? custom("条目", item)}
          name={"#" + (index + 1)}
          tools={
            <RowActions
              items={value}
              index={index}
              label={"第" + (index + 1) + "项"}
              change={(next) => update(path, next)}
            />
          }
        />
      ))}
      {value.length > count && (
        <button type="button" className="action" onClick={() => setCount(count + 32)}>
          再显示 32 项
        </button>
      )}
      <div className="flex items-center gap-2">
        {!spec.item && (
          <select
            aria-label="条目类型"
            className="control"
            value={type}
            onChange={(e) => setType(e.target.value)}
          >
            {Object.keys(types).map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        )}
        <button
          type="button"
          className="action ghost-outline"
          onClick={() => {
            update([...path, -1], spec.item ? spec.item.initial : types[type]);
            setCount(Math.max(count, value.length + 1));
          }}
        >
          <Plus size={14} />
          添加{spec.item?.label ?? "条目"}
        </button>
      </div>
    </div>
  );
}

function Node({
  spec,
  value,
  path,
  tools,
  name,
}: NodeProps & { tools?: ReactNode; name?: string }) {
  const { update } = useContext(Editor);
  const { generate } = spec;
  const [open, setOpen] = useState(path.length <= 2 || !!spec.axes);
  const container = Array.isArray(value) || isRow(value);
  const heading = (
    <>
      <strong className="text-sm font-medium">{spec.label}</strong>
      {name && name !== spec.label && (
        <code className="break-all text-xs text-zinc-400">{name}</code>
      )}
    </>
  );
  const content = Array.isArray(value) ? (
    <ArrayFields path={path} spec={spec} value={value} />
  ) : isRow(value) ? (
    <ObjectFields path={path} spec={spec} value={value} />
  ) : (
    <Scalar spec={spec} value={value} path={path} />
  );
  if (!path.length) return content;
  const actions = (
    <div className="flex min-w-0 flex-wrap items-center gap-1">
      {generate && (
        <button
          type="button"
          className="action min-h-8 gap-1.5 px-2 text-xs text-emerald-300"
          aria-label={`随机生成 ${spec.label}`}
          onClick={() => update(path, generate())}
        >
          <Dices size={15} />
          随机生成
        </button>
      )}
      <Variants value={value} spec={spec} path={path} />
      {spec.molang && (typeof value === "number" || typeof value === "string") &&
        <MolangButton value={value} change={(text) => update(path, text)} />}
      {tools}
    </div>
  );
  return (
    <section
      data-outline={path.length === 1 ? spec.label : undefined}
      data-field={path.length > 1 ? spec.label : undefined}
      data-keywords={name}
      className={
        path.length <= 2
          ? "min-w-0 rounded-xl border border-ink/10 bg-zinc-900/60 p-3"
          : "min-w-0 border-l-2 border-ink/10 pl-2 sm:pl-3"
      }
    >
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-1">
        {container ? (
          <button
            type="button"
            data-expand aria-expanded={open}
            className="flex min-w-0 flex-1 flex-wrap items-center gap-2 py-2 text-left"
            onClick={() => setOpen(!open)}
          >
            <span className="text-emerald-300">{open ? "▾" : "▸"}</span>
            {heading}
            <span className="chip">{Object.keys(value).length}</span>
          </button>
        ) : (
          <div className="flex flex-wrap items-center gap-2 py-1">{heading}</div>
        )}
        {actions}
      </div>
      {(!container || open) && (
        <div className="mt-1 min-w-0 space-y-2">
          {spec.hint && <p className="text-xs leading-relaxed text-zinc-400">{spec.hint}</p>}
          {content}
        </div>
      )}
    </section>
  );
}

export function JsonTreeEditor({ spec, value, ...tools }: Omit<NodeProps, "path"> & Tools) {
  return (
    <Editor.Provider value={tools}>
      <Node spec={spec} value={value} path={[]} />
    </Editor.Provider>
  );
}
