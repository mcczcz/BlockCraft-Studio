import { AddName, ValuesField, without } from "./DefinitionControls.js";
import { Field, NumberField } from "./DefinitionForm.js";
import { JsonField } from "./ComponentOptions.js";
import { type Row, obj, str, isRow } from "./blockLoot.js";
import { MolangButton } from "./MolangEditor.js";
import { EventFlow } from "./EventFlow.js";

const defaults: Record<string, Row> = {
  bool: { default: false },
  int: { default: 0, range: [0, 10] },
  float: { default: 0, range: [0, 1] },
  enum: { default: "off", values: ["off", "on"] },
};
function PropertyValue({
  property,
  value,
  change,
  properties,
}: { property: Row; value: unknown; change: (value: unknown) => void; properties?: Row }) {
  const type = str(property.type);
  const choices = Array.isArray(property.values) ? property.values : [];
  const expression = typeof value === "string" && (type !== "enum" || !choices.includes(value));
  const range = Array.isArray(property.range) ? property.range : [];
  return (
    <div className="flex min-w-0 items-center gap-2">
      <div className="min-w-0 flex-1">
        {expression ? (
          <input
            aria-label="Molang 表达式"
            className="control w-full font-mono"
            value={value}
            onChange={(e) => change(e.target.value)}
          />
        ) : type === "bool" ? (
          <select
            className="control w-full"
            aria-label="布尔值"
            value={String(value)}
            onChange={(e) => change(e.target.value === "true")}
          >
            <option value="true">true</option>
            <option value="false">false</option>
          </select>
        ) : type === "enum" ? (
          <select
            className="control w-full"
            aria-label="枚举值"
            value={str(value)}
            onChange={(e) => change(e.target.value)}
          >
            {choices.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        ) : (
          <NumberField
            label="数值"
            min={range[0] ?? -Number.MAX_VALUE}
            max={range[1]}
            step={type === "int" ? 1 : "any"}
            value={Number(value ?? 0)}
            onChange={change}
          />
        )}
      </div>
      {expression && <MolangButton value={value} properties={Object.keys(properties ?? {})}
        change={change} />}
      <button
        type="button"
        className="action px-2 text-xs"
        aria-pressed={expression}
        onClick={() =>
          change(
            expression
              ? (choices[0] ?? range[0] ?? false)
              : type === "enum"
                ? "'" + value + "'"
                : "return " + value + ";",
          )
        }
      >
        Molang
      </button>
    </div>
  );
}
function Property({ property, change }: { property: Row; change: (next: Row) => void }) {
  const type = str(property.type);
  const range = property.range;
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <select
          className="control flex-1"
          aria-label="属性类型"
          value={type}
          onChange={(e) => {
            const type = e.target.value;
            change({ ...without(without(property, "range"), "values"), type, ...defaults[type] });
          }}
        >
          {!defaults[type] && <option disabled>{type}</option>}
          {Object.keys(defaults).map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <label className="flex gap-2 text-sm">
          <input
            type="checkbox"
            checked={property.client_sync === true}
            onChange={(e) => change({ ...property, client_sync: e.target.checked })}
          />
          同步到客户端
        </label>
      </div>
      {Array.isArray(range) && (
        <div className="grid grid-cols-2 gap-2">
          {["最小值", "最大值"].map((label, i) => (
            <NumberField
              key={label}
              label={label}
              min={i ? range[0] : -Number.MAX_VALUE}
              max={i ? undefined : range[1]}
              step={type === "int" ? 1 : "any"}
              value={range[i]}
              onChange={(n) => {
                const next = i ? [range[0], n] : [n, range[1]];
                change({
                  ...property,
                  range: next,
                  default:
                    typeof property.default === "number"
                      ? Math.max(next[0], Math.min(next[1], property.default))
                      : property.default,
                });
              }}
            />
          ))}
        </div>
      )}
      {type === "enum" && Array.isArray(property.values) && (
        <ValuesField
          values={property.values}
          change={(values) =>
            change({
              ...property,
              values,
              default:
                (property.values as unknown[]).includes(property.default) &&
                !values.includes(str(property.default))
                  ? values[0]
                  : property.default,
            })
          }
        />
      )}
      <p className="text-xs text-zinc-400">默认值</p>
      <PropertyValue
        property={property}
        value={property.default}
        change={(v) => change({ ...property, default: v })}
      />
    </>
  );
}

function EventActions({
  event,
  groups,
  properties,
  change,
}: { event: Row; groups: Row; properties: Row; change: (v: Row) => void }) {
  const assignments = obj(event.set_property);
  function setAssignments(next: Row) {
    change(
      Object.keys(next).length ? { ...event, set_property: next } : without(event, "set_property"),
    );
  }
  return (
    <>
      {["add", "remove"].map((action) => {
        const part = obj(event[action]);
        const selected = Array.isArray(part.component_groups)
          ? (part.component_groups as string[])
          : [];
        const options = Array.from(new Set([...Object.keys(groups), ...selected]));
        if (!options.length) return null;
        return (
          <fieldset className="flex flex-wrap gap-2" key={action}>
            <legend className="mb-1 text-xs text-zinc-400">
              {action === "add" ? "添加组件组" : "移除组件组"}
            </legend>
            {options.map((id) => (
              <label key={id} className="flex items-center gap-1 break-all text-sm">
                <input
                  type="checkbox"
                  checked={selected.includes(id)}
                  onChange={(e) => {
                    const list = e.target.checked
                      ? [...selected, id]
                      : selected.filter((k) => k !== id);
                    const next = list.length
                      ? { ...part, component_groups: list }
                      : without(part, "component_groups");
                    change(
                      Object.keys(next).length
                        ? { ...event, [action]: next }
                        : without(event, action),
                    );
                  }}
                />
                {id}
                {!Object.hasOwn(groups, id) && "（未定义）"}
              </label>
            ))}
          </fieldset>
        );
      })}
      {Object.entries(assignments).map(([id, v]) => (
        <div className="space-y-1" key={id}>
          <div className="flex items-center justify-between text-sm">
            <code className="break-all">{id}</code>
            <button
              type="button"
              className="action danger"
              onClick={() => setAssignments(without(assignments, id))}
            >
              移除赋值
            </button>
          </div>
          {isRow(properties[id]) ? (
            <PropertyValue
              property={properties[id]}
              properties={properties}
              value={v}
              change={(n) => setAssignments({ ...assignments, [id]: n })}
            />
          ) : (
            <JsonField
              label="未定义属性"
              value={v}
              change={(n) => setAssignments({ ...assignments, [id]: n })}
            />
          )}
        </div>
      ))}
      {!!Object.keys(properties).length && (
        <select
          className="control w-full"
          aria-label="事件属性赋值"
          value=""
          onChange={(e) => {
            const id = e.target.value;
            setAssignments({ ...assignments, [id]: obj(properties[id]).default ?? false });
          }}
        >
          <option value="" disabled>
            ＋ 设置属性
          </option>
          {Object.keys(properties).map((id) => (
            <option key={id} disabled={id in assignments}>
              {id}
            </option>
          ))}
        </select>
      )}
    </>
  );
}

export function EntityBehavior({ body, update }: { body: Row; update: (patch: Row) => void }) {
  const description = obj(body.description),
    properties = obj(description.properties),
    groups = obj(body.component_groups);
  return (
    <>
      {["properties", "events"].map((key) => {
        const prop = key === "properties";
        const label = prop ? "属性" : "事件";
        const entries = prop ? properties : obj(body.events);
        function set(next: Row) {
          const value = Object.keys(next).length ? next : undefined;
          update(prop ? { description: { ...description, properties: value } } : { events: value });
        }
        return (
          <section key={key} className="surface min-w-0 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-semibold">实体{label} · {key}</h2>
              {!prop && <EventFlow events={entries} change={set}
                actions={(event, change) => (
                  <EventActions event={event} groups={groups} properties={properties} change={change} />
                )} />}
            </div>
            {Object.entries(entries).map(([id, raw]) => {
              const change = (next: Row) => set({ ...entries, [id]: next });
              return (
                <div key={id} data-outline={id} data-keywords={label} className="space-y-2 border-t border-ink/10 pt-2">
                  <div className="flex items-center justify-between gap-2">
                    <code className="break-all text-sm">{id}</code>
                    <button
                      className="action danger"
                      type="button"
                      onClick={() => {
                        if (window.confirm("删除" + label + " " + id + "？已有引用需要另行调整。"))
                          set(without(entries, id));
                      }}
                    >
                      删除{label}
                    </button>
                  </div>
                  {prop ? (
                    <Property property={obj(raw)} change={change} />
                  ) : (
                    <>
                      <EventActions event={obj(raw)} groups={groups} properties={properties} change={change} />
                      <details>
                        <summary className="cursor-pointer text-sm text-zinc-400">完整响应 · JSON</summary>
                        <JsonField label="事件响应" value={raw} change={(v) => {
                          if (isRow(v)) change(v);
                        }} />
                      </details>
                    </>
                  )}
                </div>
              );
            })}
            <AddName
              label={"添加" + label}
              placeholder={
                prop
                  ? str(description.identifier).split(":")[0] + ":active"
                  : "minecraft:entity_spawned"
              }
              namespaced={prop}
              entries={entries}
              add={(id) => set({ ...entries, [id]: prop ? { type: "bool", default: false } : {} })}
            />
          </section>
        );
      })}
    </>
  );
}
