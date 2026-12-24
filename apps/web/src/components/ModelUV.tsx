import { useRef, useState } from "react";
import {
  type Cube,
  type Face,
  type UVMap,
  type V2,
  type V3,
  directions,
  faceUV,
} from "./entityModel.js";

export function Coordinates<T extends V2 | V3>({
  label,
  value,
  change,
  min,
  step = 0.5,
  labels,
}: {
  label: string;
  value: T;
  change: (v: T) => void;
  min?: number;
  step?: number;
  labels?: string[];
}) {
  return (
    <fieldset className="min-w-0 space-y-1">
      <legend className="text-xs text-zinc-300">{label}</legend>
      <div className={"grid gap-1 " + (value.length === 3 ? "grid-cols-3" : "grid-cols-2")}>
        {value.map((v, i) => {
          const axis = (labels ?? (value.length === 3 ? ["X", "Y", "Z"] : ["U", "V"]))[i];
          return (
            <label
              key={i}
              className="flex min-w-0 items-center gap-1 rounded-lg bg-zinc-950 pl-1 text-xs text-zinc-400"
            >
              {axis}
              <input
                className="control w-full px-1 text-xs"
                type="number"
                aria-label={label + " " + axis}
                step={step}
                min={min}
                value={v}
                onFocus={(e) => e.currentTarget.select()}
                onChange={(e) => {
                  const n = e.target.valueAsNumber;
                  if (!Number.isFinite(n)) return;
                  const next = [...value] as T;
                  next[i] = min === undefined ? n : Math.max(min, n);
                  change(next);
                }}
              />
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

const labels = { up: "上", down: "下", north: "北", south: "南", east: "东", west: "西" };
export function ModelUV({
  cube,
  width,
  height,
  texture,
  change,
}: {
  cube: Cube;
  width: number;
  height: number;
  texture: string;
  change: (p: Partial<Cube>, merge?: string) => void;
}) {
  const [face, setFace] = useState<Face>("north");
  const uv = cube.uv ?? [0, 0];
  const single = Array.isArray(uv);
  const rect = faceUV(cube, face);
  const origin = single ? uv : (rect?.uv ?? ([0, 0] as V2));
  const drag = useRef<{ x: number; y: number; origin: V2; key: string } | null>(null);
  function move(v: V2, key?: string) {
    change({ uv: single ? v : { ...uv, [face]: { ...rect, uv: v } } }, key);
  }
  function convert() {
    if (single) {
      const map: UVMap = {};
      for (const f of directions) map[f] = faceUV(cube, f);
      change({ uv: map });
    } else if (window.confirm("改用整盒展开会重新排列六个面的 UV，可撤销。继续吗？"))
      change({ uv: [0, 0] });
  }
  const outside = directions.some((f) => {
    const r = faceUV(cube, f);
    return (
      r &&
      r.uv.some(
        (a, i) =>
          Math.min(a, a + r.uv_size[i]!) < 0 ||
          Math.max(a, a + r.uv_size[i]!) > (i === 0 ? width : height),
      )
    );
  });
  return (
    <div className="space-y-2 border-t border-ink/10 pt-3">
      <div className="flex flex-wrap items-center justify-between">
        <h3 className="text-sm font-semibold">贴图位置 · UV</h3>
        <button type="button" className="action px-1 text-xs text-emerald-300" onClick={convert}>
          {single ? "拆成六面" : "改用整盒展开"}
        </button>
      </div>
      <p className="text-xs text-zinc-400">
        {single
          ? "拖动贴图上的框，移动整个方块的取图位置。"
          : "选一个面，拖动选框调整取图位置。宽高为负时翻转。"}
      </p>
      {!single && (
        <div className="grid grid-cols-6">
          {directions.map((f) => (
            <button
              key={f}
              type="button"
              className="action min-h-7 px-0 text-xs"
              aria-pressed={face === f}
              onClick={() => setFace(f)}
            >
              {labels[f]}
            </button>
          ))}
        </div>
      )}
      <div
        className="alpha-board relative mx-auto touch-none select-none overflow-hidden rounded-lg border border-ink/15"
        style={{
          width: "min(100%, " + (194 * width) / height + "px)",
          aspectRatio: width + "/" + height,
          cursor: "move",
        }}
        onPointerDown={(e) => {
          if (!e.isPrimary || !rect) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { x: e.clientX, y: e.clientY, origin, key: "drag" + e.timeStamp };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d || !e.isPrimary) return;
          const box = e.currentTarget.getBoundingClientRect();
          move(
            [
              d.origin[0] + Math.round(((e.clientX - d.x) * width) / box.width),
              d.origin[1] + Math.round(((e.clientY - d.y) * height) / box.height),
            ],
            d.key,
          );
        }}
        onLostPointerCapture={() => {
          drag.current = null;
        }}
      >
        <img
          src={"data:image/png;base64," + texture}
          alt="模型贴图"
          draggable={false}
          className="pointer-events-none block size-full [image-rendering:pixelated]"
        />
        {directions.map((f) => {
          const area = faceUV(cube, f);
          if (!area || (!single && f !== face)) return null;
          const [u, v] = area.uv,
            [w, h] = area.uv_size;
          return (
            <div
              key={f}
              className="pointer-events-none absolute grid place-items-center overflow-hidden border border-emerald-100 bg-emerald-950/35 text-[10px] text-white"
              style={{
                left: (Math.min(u, u + w) / width) * 100 + "%",
                top: (Math.min(v, v + h) / height) * 100 + "%",
                width: (Math.abs(w) / width) * 100 + "%",
                height: (Math.abs(h) / height) * 100 + "%",
              }}
            >
              {labels[f]}
            </div>
          );
        })}
      </div>
      {outside && (
        <p className="text-xs text-amber-300">部分选框超出贴图，请调小坐标或增大贴图尺寸。</p>
      )}
      {single || rect ? (
        <Coordinates label="起点" value={origin} step={1} change={(v) => move(v)} />
      ) : (
        <button type="button" className="action ghost-outline w-full" onClick={() => move([0, 0])}>
          给{labels[face]}面添加贴图
        </button>
      )}
      {!single && rect && (
        <>
          <Coordinates
            label="取图大小"
            labels={["宽", "高"]}
            value={rect.uv_size}
            step={1}
            change={(v) => change({ uv: { ...uv, [face]: { ...rect, uv_size: v } } })}
          />
          <button
            type="button"
            className="action danger w-full text-xs"
            onClick={() => {
              const next = { ...uv };
              delete next[face];
              change({ uv: next });
            }}
          >
            隐藏{labels[face]}面
          </button>
        </>
      )}
    </div>
  );
}
