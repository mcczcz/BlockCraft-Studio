import { PLACEHOLDER_PNG_BASE64 } from "@mc-studio/bedrock";
import {
  Circle,
  Eraser,
  Grid2X2,
  Minus,
  PaintBucket,
  Pencil,
  Pipette,
  Redo2,
  RectangleHorizontal,
  Trash2,
  Undo2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { type PointerEvent, useEffect, useRef, useState } from "react";
import { useProjectStore } from "../store/projectStore.js";
import { Panel } from "./Panel.js";

const tools = {
  pencil: { label: "画笔", icon: Pencil },
  erase: { label: "橡皮", icon: Eraser },
  fill: { label: "填充", icon: PaintBucket },
  sample: { label: "取色", icon: Pipette },
  line: { label: "直线", icon: Minus },
  rect: { label: "矩形", icon: RectangleHorizontal },
  rectFill: { label: "实心矩形", icon: Grid2X2 },
  ellipse: { label: "椭圆", icon: Circle },
  ellipseFill: { label: "实心椭圆", icon: Circle },
};
type Tool = keyof typeof tools;
const colors = [
  "#ffffff",
  "#cbd5e1",
  "#8291a7",
  "#475569",
  "#242635",
  "#09090b",
  "#fda4af",
  "#ef4444",
  "#a81936",
  "#fdba74",
  "#f97316",
  "#92400e",
  "#fde68a",
  "#facc15",
  "#a3e635",
  "#34d399",
  "#059669",
  "#14532d",
  "#67e8f9",
  "#38bdf8",
  "#2563eb",
  "#4338ca",
  "#a78bfa",
  "#f472b6",
];
type Point = { x: number; y: number };
interface Stroke {
  from: Point;
  start: Point;
  before: ImageData;
  tool: Tool;
}
function pixels(ctx: CanvasRenderingContext2D) {
  return ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height);
}
function fillArea(ctx: CanvasRenderingContext2D, point: Point, color: string) {
  const image = pixels(ctx);
  const { width, height, data } = image;
  const index = point.y * width + point.x;
  const values = new Uint32Array(data.buffer);
  const old = values[index];
  const rgba = new Uint8Array([1, 3, 5, 7].map((i) => Number.parseInt(color.slice(i, i + 2), 16)));
  const next = new Uint32Array(rgba.buffer)[0]!;
  if (old === next) return;
  const stack = [index];
  while (stack.length) {
    const i = stack.pop()!;
    if (values[i] !== old) continue;
    values[i] = next;
    if (i % width > 0) stack.push(i - 1);
    if (i % width < width - 1) stack.push(i + 1);
    if (i >= width) stack.push(i - width);
    if (i < width * (height - 1)) stack.push(i + width);
  }
  ctx.putImageData(image, 0, 0);
}

interface Props {
  path?: string;
  source?: string;
  itemPath?: string;
  shared?: number;
  onClose: () => void;
  onSaved: () => void;
}

export function PixelEditor({ path, source, itemPath, shared = 0, onClose, onSaved }: Props) {
  const changeTexture = useProjectStore((s) => s.changeTexture);
  const canvas = useRef<HTMLCanvasElement>(null);
  const thumbnail = useRef<HTMLCanvasElement>(null);
  const stroke = useRef<Stroke | null>(null);
  const [tool, setTool] = useState<Tool>("pencil");
  const [color, setColor] = useState("#34d399");
  const [alpha, setAlpha] = useState(255);
  const [size, setSize] = useState(16);
  const [dimensions, setDimensions] = useState({ width: 16, height: 16 });
  const [ready, setReady] = useState(false);
  const [grid, setGrid] = useState(true);
  const [brushSize, setBrushSize] = useState(1);
  const [mirrorX, setMirrorX] = useState(false);
  const [mirrorY, setMirrorY] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [recent, setRecent] = useState<string[]>([]);
  const [name, setName] = useState(
    path
      ? path
          .split("/")
          .at(-1)
          ?.replace(/\.png$/i, "") + "_copy"
      : "",
  );
  const [copy, setCopy] = useState(!path || shared > 1);
  const [error, setError] = useState("");
  const [past, setPast] = useState<ImageData[]>([]);
  const [future, setFuture] = useState<ImageData[]>([]);
  const [position, setPosition] = useState<Point>();
  const blank = !source || source === PLACEHOLDER_PNG_BASE64;
  const { width, height } = dimensions;
  const rgba = color + alpha.toString(16).padStart(2, "0");
  const dirty = past.length > 0;
  function preview() {
    const small = thumbnail.current!;
    const ctx = small.getContext("2d")!;
    ctx.clearRect(0, 0, small.width, small.height);
    ctx.drawImage(canvas.current!, 0, 0);
  }
  function selectColor(value: string) {
    setColor(value.slice(0, 7));
    setAlpha(value.length === 9 ? Number.parseInt(value.slice(7, 9), 16) : 255);
    if (tool !== "fill") setTool("pencil");
    setRecent((list) => [value, ...list.filter((item) => item !== value)].slice(0, 12));
  }
  useEffect(() => {
    const main = canvas.current!;
    const small = thumbnail.current!;
    function load(w: number, h: number, image?: HTMLImageElement) {
      if (w > 512 || h > 512) {
        setError("像素编辑器支持最大 512 × 512 像素的 PNG。原图已保留。");
        return;
      }
      main.width = small.width = w;
      main.height = small.height = h;
      const ctx = main.getContext("2d", { willReadFrequently: true })!;
      if (image) ctx.drawImage(image, 0, 0);
      if (image) {
        const data = ctx.getImageData(0, 0, w, h).data;
        const palette: string[] = [];
        for (let i = 0; i < data.length && palette.length < 12; i += 4) {
          if (!data[i + 3]) continue;
          const value =
            "#" +
            [data[i], data[i + 1], data[i + 2], data[i + 3]]
              .map((n) => n!.toString(16).padStart(2, "0"))
              .join("");
          if (!palette.includes(value)) palette.push(value);
        }
        setRecent(palette);
      } else setRecent([]);
      setDimensions({ width: w, height: h });
      setPast([]);
      setFuture([]);
      setReady(true);
      preview();
    }
    if (blank) {
      load(size, size);
      return;
    }
    const image = new Image();
    image.onload = () => load(image.naturalWidth, image.naturalHeight, image);
    image.onerror = () => setError("无法解码这张 PNG，请重新选择。");
    image.src = "data:image/png;base64," + source;
    return () => {
      image.onload = null;
      image.onerror = null;
    };
  }, [source, size, blank]);
  useEffect(() => {
    function shortcuts(event: KeyboardEvent) {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement)
        return;
      const shortcut: Record<string, Tool> = {
        b: "pencil",
        e: "erase",
        g: "fill",
        i: "sample",
        l: "line",
        r: "rect",
        o: "ellipse",
      };
      const next = shortcut[event.key.toLowerCase()];
      if (!next) return;
      event.preventDefault();
      setTool(next);
    }
    window.addEventListener("keydown", shortcuts);
    return () => window.removeEventListener("keydown", shortcuts);
  }, []);

  function close() {
    if (!dirty || window.confirm("要放弃未保存的绘制内容吗？")) onClose();
  }
  function remember(image: ImageData) {
    setPast((list) => [...list.slice(-29), image]);
    setFuture([]);
  }
  function travel(redo: boolean) {
    const list = redo ? future : past;
    const image = list.at(-1);
    if (!image || stroke.current) return;
    const ctx = canvas.current!.getContext("2d")!;
    const current = pixels(ctx);
    if (redo) {
      setPast([...past, current]);
      setFuture(future.slice(0, -1));
    } else {
      setFuture([...future, current]);
      setPast(past.slice(0, -1));
    }
    ctx.putImageData(image, 0, 0);
    preview();
  }
  function point(e: PointerEvent<HTMLCanvasElement>) {
    const bounds = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.min(
        width - 1,
        Math.max(0, Math.floor(((e.clientX - bounds.left) * width) / bounds.width)),
      ),
      y: Math.min(
        height - 1,
        Math.max(0, Math.floor(((e.clientY - bounds.top) * height) / bounds.height)),
      ),
    };
  }
  function paint(to: Point) {
    const current = stroke.current;
    if (!current) return;
    const ctx = canvas.current!.getContext("2d")!;
    const { from } = current;
    if (["line", "rect", "rectFill", "ellipse", "ellipseFill"].includes(current.tool)) {
      const image = new ImageData(new Uint8ClampedArray(current.before.data), width, height);
      ctx.putImageData(image, 0, 0);
      const points: Point[] = [];
      const add = (x: number, y: number) => {
        for (let dy = 0; dy < brushSize; dy++)
          for (let dx = 0; dx < brushSize; dx++) {
            points.push({
              x: Math.max(0, Math.min(width - 1, x + dx - Math.floor(brushSize / 2))),
              y: Math.max(0, Math.min(height - 1, y + dy - Math.floor(brushSize / 2))),
            });
          }
      };
      const left = Math.min(current.start.x, to.x),
        right = Math.max(current.start.x, to.x);
      const top = Math.min(current.start.y, to.y),
        bottom = Math.max(current.start.y, to.y);
      if (current.tool === "line") {
        const steps = Math.max(
          Math.abs(to.x - current.start.x),
          Math.abs(to.y - current.start.y),
          1,
        );
        for (let i = 0; i <= steps; i++)
          add(
            Math.round(current.start.x + ((to.x - current.start.x) * i) / steps),
            Math.round(current.start.y + ((to.y - current.start.y) * i) / steps),
          );
      } else if (current.tool === "rect" || current.tool === "rectFill") {
        for (let y = top; y <= bottom; y++)
          for (let x = left; x <= right; x++)
            if (
              current.tool === "rectFill" ||
              x === left ||
              x === right ||
              y === top ||
              y === bottom
            )
              add(x, y);
      } else {
        const rx = Math.max((right - left) / 2, 0.5),
          ry = Math.max((bottom - top) / 2, 0.5),
          cx = (left + right) / 2,
          cy = (top + bottom) / 2;
        const band = brushSize / Math.max(1, Math.min(rx, ry));
        for (let y = top; y <= bottom; y++)
          for (let x = left; x <= right; x++) {
            const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
            if (
              current.tool === "ellipseFill"
                ? d <= 1
                : d <= 1 && (rx <= 1 || ry <= 1 || d >= (1 - band) ** 2)
            )
              add(x, y);
          }
      }
      ctx.fillStyle = rgba;
      for (const p of points) {
        for (const q of [
          p,
          ...(mirrorX ? [{ x: width - 1 - p.x, y: p.y }] : []),
          ...(mirrorY ? [{ x: p.x, y: height - 1 - p.y }] : []),
          ...(mirrorX && mirrorY ? [{ x: width - 1 - p.x, y: height - 1 - p.y }] : []),
        ]) {
          ctx.clearRect(q.x, q.y, 1, 1);
          if (current.tool !== "erase") ctx.fillRect(q.x, q.y, 1, 1);
        }
      }
      current.from = to;
      preview();
      return;
    }
    const steps = Math.max(Math.abs(to.x - from.x), Math.abs(to.y - from.y), 1);
    ctx.fillStyle = rgba;
    for (let i = 0; i <= steps; i++) {
      const x = Math.round(from.x + ((to.x - from.x) * i) / steps);
      const y = Math.round(from.y + ((to.y - from.y) * i) / steps);
      for (let dy = 0; dy < brushSize; dy++)
        for (let dx = 0; dx < brushSize; dx++) {
          const px = Math.max(0, Math.min(width - 1, x + dx - Math.floor(brushSize / 2))),
            py = Math.max(0, Math.min(height - 1, y + dy - Math.floor(brushSize / 2)));
          for (const q of [
            { x: px, y: py },
            ...(mirrorX ? [{ x: width - 1 - px, y: py }] : []),
            ...(mirrorY ? [{ x: px, y: height - 1 - py }] : []),
            ...(mirrorX && mirrorY ? [{ x: width - 1 - px, y: height - 1 - py }] : []),
          ]) {
            ctx.clearRect(q.x, q.y, 1, 1);
            if (current.tool !== "erase") ctx.fillRect(q.x, q.y, 1, 1);
          }
        }
    }
    current.from = to;
    preview();
  }
  function begin(e: PointerEvent<HTMLCanvasElement>) {
    if (!ready || !e.isPrimary || stroke.current) return;
    const pos = point(e);
    const ctx = e.currentTarget.getContext("2d")!;
    const selected = e.button === 2 ? "erase" : tool;
    if (selected === "sample") {
      const data = ctx.getImageData(pos.x, pos.y, 1, 1).data;
      setColor("#" + [...data.slice(0, 3)].map((n) => n.toString(16).padStart(2, "0")).join(""));
      setAlpha(data[3] ?? 255);
      setTool("pencil");
      return;
    }
    const before = pixels(ctx);
    if (selected === "fill") {
      fillArea(ctx, pos, rgba);
      remember(before);
      preview();
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    stroke.current = { from: pos, start: pos, before, tool: selected };
    if (!["line", "rect", "rectFill", "ellipse", "ellipseFill"].includes(selected)) paint(pos);
  }
  function end() {
    if (!stroke.current) return;
    const { before } = stroke.current;
    remember(before);
    stroke.current = null;
  }
  function save() {
    try {
      const png = canvas.current!.toDataURL("image/png").split(",")[1];
      changeTexture({ itemPath, path: copy ? name.trim() : path!, replace: !copy, png });
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <Panel title={path ? "编辑贴图" : "新建贴图"} layout="editor" onClose={close}>
      <div
        data-pixel-editor
        className="min-h-0 flex-1 overflow-y-auto"
        onKeyDown={(e) => {
          if (
            (e.metaKey || e.ctrlKey) &&
            !(e.target instanceof HTMLInputElement) &&
            ["z", "y"].includes(e.key.toLowerCase())
          ) {
            e.preventDefault();
            travel(e.shiftKey || e.key.toLowerCase() === "y");
          }
        }}
      >
        <div className="grid min-h-full md:grid-cols-[minmax(0,1fr)_18rem]">
          <div className="flex min-w-0 flex-col bg-zinc-950">
            <div className="flex flex-wrap items-center justify-center gap-1 border-b border-ink/8 p-2">
              {(Object.keys(tools) as Tool[]).map((id) => {
                const { icon: Icon, label } = tools[id];
                return (
                  <button
                    key={id}
                    type="button"
                    title={label}
                    aria-label={label}
                    aria-pressed={tool === id}
                    className="action gap-1 px-2 text-xs"
                    onClick={() => setTool(id)}
                  >
                    <Icon size={16} />
                    <span className="hidden lg:inline">{label}</span>
                    <kbd className="hidden text-[10px] text-zinc-500 xl:inline">
                      {id === "pencil"
                        ? "B"
                        : id === "erase"
                          ? "E"
                          : id === "fill"
                            ? "G"
                            : id === "sample"
                              ? "I"
                              : id === "line"
                                ? "L"
                                : id === "rect" || id === "rectFill"
                                  ? "R"
                                  : "O"}
                    </kbd>
                  </button>
                );
              })}
              <span className="mx-1 h-5 w-px bg-zinc-700" />
              <button
                className="action px-2"
                type="button"
                title="像素网格"
                aria-label="像素网格"
                aria-pressed={grid}
                onClick={() => setGrid(!grid)}
              >
                <Grid2X2 size={16} />
              </button>
              <button
                className="action px-2 disabled:opacity-30"
                type="button"
                aria-label="撤销笔画"
                title="撤销笔画"
                disabled={!past.length}
                onClick={() => travel(false)}
              >
                <Undo2 size={16} />
              </button>
              <button
                className="action px-2 disabled:opacity-30"
                type="button"
                aria-label="重做笔画"
                title="重做笔画"
                disabled={!future.length}
                onClick={() => travel(true)}
              >
                <Redo2 size={16} />
              </button>
              <button
                className="action danger px-2"
                type="button"
                title="清空画布"
                aria-label="清空画布"
                disabled={!ready}
                onClick={() => {
                  const ctx = canvas.current!.getContext("2d")!;
                  remember(pixels(ctx));
                  ctx.clearRect(0, 0, width, height);
                  preview();
                }}
              >
                <Trash2 size={16} />
              </button>
              <span className="mx-1 h-5 w-px bg-zinc-700" />
              <label className="flex items-center gap-1 text-xs text-zinc-400">
                笔刷
                <select
                  aria-label="笔刷大小"
                  className="control min-h-8 w-16 px-1"
                  value={brushSize}
                  onChange={(e) => setBrushSize(Number(e.target.value))}
                >
                  {[1, 2, 3, 4, 5, 8].map((value) => (
                    <option key={value} value={value}>
                      {value} px
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                className="action px-2 text-xs"
                aria-pressed={mirrorX}
                title="水平镜像"
                onClick={() => setMirrorX(!mirrorX)}
              >
                ↔
              </button>
              <button
                type="button"
                className="action px-2 text-xs"
                aria-pressed={mirrorY}
                title="垂直镜像"
                onClick={() => setMirrorY(!mirrorY)}
              >
                ↕
              </button>
            </div>
            <div className="grid min-h-0 flex-1 place-items-center overflow-auto p-4">
              <div
                className="alpha-board relative ring-1 ring-zinc-700"
                style={{
                  aspectRatio: width + "/" + height,
                  width: "100%",
                  maxWidth:
                    "min(" +
                    580 * zoom * Math.min(1, width / height) +
                    "px," +
                    (58 * width) / height +
                    "dvh)",
                }}
              >
                <canvas
                  ref={canvas}
                  tabIndex={0}
                  aria-label="像素画布"
                  className="block size-full touch-none select-none [image-rendering:pixelated] cursor-crosshair"
                  onContextMenu={(e) => e.preventDefault()}
                  onPointerDown={begin}
                  onPointerMove={(e) => {
                    if (e.isPrimary) {
                      const pos = point(e);
                      setPosition(pos);
                      paint(pos);
                    }
                  }}
                  onPointerLeave={() => setPosition(undefined)}
                  onLostPointerCapture={end}
                  onPointerUp={end}
                  onPointerCancel={end}
                />
                {grid && Math.max(width, height) <= 64 && (
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{
                      backgroundImage:
                        "linear-gradient(to right,#ffffff20 1px,transparent 1px),linear-gradient(to bottom,#ffffff20 1px,transparent 1px)",
                      backgroundSize: 100 / width + "% " + 100 / height + "%",
                    }}
                  />
                )}
              </div>
            </div>
            <div className="flex items-center justify-between px-4 pb-3 text-xs text-zinc-400">
              <span className="flex items-center gap-2">
                <span
                  className="size-4 rounded border border-ink/20"
                  style={{ backgroundColor: rgba }}
                />
                {tools[tool].label}
              </span>
              {position && (
                <span>
                  X {position.x} · Y {position.y}
                </span>
              )}
              <span>
                {width} × {height} px
              </span>
              <span className="flex items-center gap-1">
                <button
                  type="button"
                  className="action min-h-7 px-1"
                  aria-label="缩小画布"
                  onClick={() => setZoom(Math.max(0.5, Math.round((zoom - 0.25) * 4) / 4))}
                >
                  <ZoomOut size={14} />
                </button>
                <input
                  aria-label="画布缩放"
                  type="range"
                  min=".5"
                  max="4"
                  step=".25"
                  className="w-16 accent-emerald-400"
                  value={zoom}
                  onChange={(e) => setZoom(Number(e.target.value))}
                />
                <button
                  type="button"
                  className="action min-h-7 px-1"
                  aria-label="放大画布"
                  onClick={() => setZoom(Math.min(4, Math.round((zoom + 0.25) * 4) / 4))}
                >
                  <ZoomIn size={14} />
                </button>
                {Math.round(zoom * 100)}%
              </span>
            </div>
          </div>
          <div className="space-y-5 border-ink/8 p-4 md:border-l">
            <div className="flex items-center gap-3">
              <div className="alpha-board grid size-20 shrink-0 place-items-center rounded-lg">
                <canvas
                  ref={thumbnail}
                  className="max-h-full max-w-full [image-rendering:pixelated]"
                  style={{
                    width: width >= height ? "100%" : "auto",
                    height: height > width ? "100%" : "auto",
                  }}
                />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="mb-1 text-xs text-zinc-400">实时预览</h3>
                {blank ? (
                  <select
                    className="control w-full"
                    aria-label="画布尺寸"
                    value={size}
                    onChange={(e) => {
                      if (!dirty || window.confirm("更改尺寸会清空当前画布，继续吗？"))
                        setSize(Number(e.target.value));
                    }}
                  >
                    {[16, 32, 64, 128].map((n) => (
                      <option key={n} value={n}>
                        {n} × {n}
                      </option>
                    ))}
                  </select>
                ) : (
                  <p className="break-all text-xs">{path?.split("/").at(-1)}</p>
                )}
              </div>
            </div>
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <input
                  aria-label="自定义颜色"
                  className="size-10 cursor-pointer rounded-lg bg-transparent"
                  type="color"
                  value={color}
                  onChange={(e) => selectColor(e.target.value)}
                />
                <code className="text-xs uppercase">{color}</code>
                <span className="ml-auto text-xs text-zinc-400">
                  不透明度 {Math.round((alpha / 255) * 100)}%
                </span>
              </div>
              <input
                type="range"
                aria-label="不透明度"
                className="block w-full accent-emerald-400"
                min="0"
                max="255"
                value={alpha}
                onChange={(e) => setAlpha(Number(e.target.value))}
              />
              <div className="grid grid-cols-6 gap-2 [@media(pointer:coarse)]:grid-cols-4 max-[360px]:grid-cols-4">
                {colors.map((value) => (
                  <button
                    type="button"
                    key={value}
                    aria-label={value}
                    aria-pressed={color === value}
                    className="aspect-square rounded-md aria-pressed:ring-2 aria-pressed:ring-ink aria-pressed:ring-offset-2 aria-pressed:ring-offset-zinc-900"
                    style={{ backgroundColor: value }}
                    onClick={() => selectColor(value)}
                  />
                ))}
              </div>
              {!!recent.length && (
                <div className="space-y-2">
                  <p className="text-xs text-zinc-400">原图与最近使用</p>
                  <div className="grid grid-cols-8 gap-1.5">
                    {recent.map((value) => (
                      <button
                        key={value}
                        type="button"
                        title={value}
                        aria-label={"取色 " + value}
                        aria-pressed={rgba === value}
                        className="alpha-board aspect-square rounded border border-ink/15 aria-pressed:ring-2 aria-pressed:ring-emerald-400"
                        style={{ backgroundColor: value }}
                        onClick={() => selectColor(value.slice(0, 7) + (value.slice(7) || "ff"))}
                      />
                    ))}
                  </div>
                </div>
              )}
              <div className="rounded-lg border border-ink/8 bg-zinc-950/60 p-2 text-xs text-zinc-400">
                右键临时擦除 · {mirrorX || mirrorY ? "镜像绘制已开启" : "镜像绘制已关闭"} ·{" "}
                {brushSize} px 笔刷
              </div>
            </div>
            <div className="space-y-3 border-t border-ink/8 pt-4">
              {path && (
                <div className="flex rounded-lg bg-zinc-950 p-1">
                  <button
                    className="action flex-1 px-1 text-xs"
                    type="button"
                    aria-pressed={!copy}
                    onClick={() => setCopy(false)}
                  >
                    更新原图
                  </button>
                  <button
                    className="action flex-1 px-1 text-xs"
                    type="button"
                    aria-pressed={copy}
                    onClick={() => setCopy(true)}
                  >
                    另存新图
                  </button>
                </div>
              )}
              {copy ? (
                <label className="grid gap-2 text-xs text-zinc-400">
                  贴图文件名
                  <input
                    className="control w-full"
                    autoCapitalize="off"
                    spellCheck={false}
                    placeholder="ruby_sword"
                    value={name}
                    onChange={(e) => {
                      setError("");
                      setName(e.target.value);
                    }}
                  />
                  <span className="break-all">RP/textures/items/{name || "…"}.png</span>
                </label>
              ) : (
                <p className="break-all text-xs leading-5 text-amber-200">
                  将更新 {path}，所有引用都会同步变化。已识别 {shared} 件物品使用此图。
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-ink/8 p-3">
        {error && (
          <p role="alert" className="mr-auto text-sm text-red-300">
            {error}
          </p>
        )}
        <button type="button" className="action" onClick={close}>
          取消
        </button>
        <button
          type="button"
          className="action primary"
          disabled={!ready || (copy ? !name.trim() : !dirty)}
          onClick={save}
        >
          {copy ? (itemPath ? "保存并使用" : "保存新图") : "更新原图"}
        </button>
      </div>
    </Panel>
  );
}
