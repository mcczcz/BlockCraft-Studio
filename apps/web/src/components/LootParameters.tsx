import { Plus } from "lucide-react";
import { RowActions } from "./DefinitionControls.js";
import { Field, NumberField } from "./DefinitionForm.js";
import { JsonTreeEditor } from "./JsonTreeEditor.js";
import { type Row, isRow, str } from "./blockLoot.js";
import { editDocument } from "./packDefinitions.js";
import { field } from "./packFields.js";

export function ParameterFields({ label, value, change }: {
  label: string;
  value: unknown;
  change: (value: unknown) => void;
}) {
  return (
    <div className="min-w-0 space-y-2">
      <h5 className="text-sm text-zinc-300">{label}</h5>
      <JsonTreeEditor
        spec={field(label, value)}
        value={value}
        audio={[]}
        choices={() => []}
        update={(path, next) =>
          change(path.length ? JSON.parse(editDocument(JSON.stringify(value), path, next)) : next)
        }
      />
    </div>
  );
}

export function LoreLines({ lines, change }: { lines: string[]; change: (lines: string[]) => void }) {
  return (
    <div className="space-y-2">
      {lines.map((line, i) => (
        <div key={i} className="flex flex-wrap items-center gap-1">
          <input
            aria-label={`描述第 ${i + 1} 行`}
            className="control min-w-0 flex-1"
            placeholder={`第 ${i + 1} 行描述`}
            value={line}
            onChange={(e) => change(lines.map((text, j) => j === i ? e.target.value : text))}
          />
          <RowActions items={lines} index={i} label={`描述第 ${i + 1} 行`} change={change} />
        </div>
      ))}
      <button className="action text-emerald-300" type="button" onClick={() => change([...lines, ""])}>
        <Plus size={14} />添加描述行
      </button>
    </div>
  );
}

const enchantNames: Record<string, string> = {
  sharpness: "锋利", smite: "亡灵杀手", bane_of_arthropods: "节肢杀手",
  knockback: "击退", fire_aspect: "火焰附加", looting: "抢夺",
  efficiency: "效率", silk_touch: "精准采集", fortune: "时运",
  unbreaking: "耐久", mending: "经验修补", vanishing: "消失诅咒",
  protection: "保护", fire_protection: "火焰保护", feather_falling: "摔落缓冲",
  blast_protection: "爆炸保护", projectile_protection: "弹射物保护",
  thorns: "荆棘", respiration: "水下呼吸", aqua_affinity: "水下速掘",
  depth_strider: "深海探索者", frost_walker: "冰霜行者", binding: "绑定诅咒",
  soul_speed: "灵魂疾行", swift_sneak: "迅捷潜行",
  power: "力量", punch: "冲击", flame: "火矢", infinity: "无限",
  multishot: "多重射击", piercing: "穿透", quick_charge: "快速装填",
  luck_of_the_sea: "海之眷顾", lure: "饵钓", impaling: "穿刺",
  riptide: "激流", loyalty: "忠诚", channeling: "引雷",
  density: "致密", breach: "破甲", wind_burst: "风爆", lunge: "突进",
};

export function Enchantments({ entries, book, change }: {
  entries: (Row | string)[];
  book: boolean;
  change: (entries: (Row | string)[]) => void;
}) {
  const key = book ? "name" : "id";
  const ids = entries.map((item) => typeof item === "string" ? item : str(item[key]));
  const nextId = Object.keys(enchantNames).find((id) => !ids.includes(id)) ?? "";
  return (
    <div className="space-y-2">
      {entries.map((entry, i) => {
        const id = ids[i]!;
        const row: Row = isRow(entry) ? entry : { id };
        const set = (item: Row | string) => change(entries.map((old, j) => j === i ? item : old));
        const setId = (value: string) => set(typeof entry === "string" ? value : { ...row, [key]: value });
        const level = book ? [row.min ?? 1, row.max ?? row.min ?? 1] : row.level;
        const range = Array.isArray(level);
        const min = Number(range ? level[0] : level ?? 1);
        const max = Number(range ? level[1] : min);
        const setRange = (low: number, high: number) =>
          set(book ? { ...row, min: low, max: high } : { ...row, level: [low, high] });
        const known = Object.hasOwn(enchantNames, id);
        return (
          <div key={i} className="@container space-y-2 rounded-lg bg-ink/[0.03] p-2">
            <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
              <span className="font-medium">附魔 {i + 1}</span>
              <RowActions items={entries} index={i} label={`附魔 ${i + 1}`} change={change} />
            </div>
            <div className={`grid gap-2 @xs:grid-cols-2 ${
              known && !range ? "@lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]" : ""
            }`}>
              <Field label="附魔类型">
                <select className="control w-full" value={known ? id : ""}
                  onChange={(e) => setId(e.target.value)}>
                  {Object.entries(enchantNames).map(([value, name]) => (
                    <option key={value} value={value}>{name} · {value}</option>
                  ))}
                  <option value="">自定义 ID</option>
                </select>
              </Field>
              {!known && (
                <Field label="附魔 ID">
                  <input className="control w-full" value={id} spellCheck={false}
                    onChange={(e) => setId(e.target.value)} />
                </Field>
              )}
              {!book && (
                <Field label="等级方式">
                  <select className="control w-full" value={range ? "range" : level == null ? "auto" : "fixed"}
                    onChange={(e) => e.target.value === "range" ? setRange(min, max) : set({ ...row, level: min })}>
                    {level == null && <option value="auto" disabled>未指定等级</option>}
                    <option value="fixed">固定等级</option>
                    <option value="range">随机范围</option>
                  </select>
                </Field>
              )}
              {(range || level != null) && (
                <NumberField label={range ? "最低等级" : "附魔等级"} min={1} value={min}
                  onChange={(n) => range ? setRange(n, Math.max(n, max)) : set({ ...row, level: n })} />
              )}
              {range && (
                <NumberField label="最高等级" min={min} value={max} onChange={(n) => setRange(min, n)} />
              )}
            </div>
          </div>
        );
      })}
      <button type="button" className="action text-emerald-300"
        onClick={() => change([...entries, book ? { name: nextId, min: 1, max: 1 } : { id: nextId, level: 1 }])}>
        <Plus size={14} />添加附魔
      </button>
    </div>
  );
}
