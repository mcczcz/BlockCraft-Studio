import { PLACEHOLDER_PNG_BASE64 } from "@mc-studio/bedrock";
import {
  Circle,
  CircleDot,
  ClipboardPaste,
  Copy,
  Eraser,
  FlipHorizontal2,
  FlipVertical2,
  Grid2X2,
  Hand,
  Maximize,
  Minus,
  Move,
  PaintBucket,
  Pencil,
  Pipette,
  RectangleHorizontal,
  Redo2,
  RotateCw,
  SquareDashed,
  SquareDashedMousePointer,
  SquareSquare,
  Trash2,
  Undo2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  type PointerEvent,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useProjectStore } from "../store/projectStore.js";
import { useUnsavedDraft } from "../store/draftGuard.js";
import { Panel } from "./Panel.js";
import { IconButton, PixelLayers } from "./PixelLayers.js";
import {
  bounds,
  brushAreas,
  composite,
  contains,
  crop,
  fillArea,
  paint,
  surface,
  transformArea,
  withImage,
  type Drawing,
  type PaintTool,
  type Point,
  type Region,
  type Transform,
} from "./pixelDrawing.js";
import { usePixelView } from "./usePixelView.js";
import { EditorAI } from "./assistant/EditorAI.js";

const tools = {
  pencil: { label: "画笔", icon: Pencil, key: "B" },
  erase: { label: "橡皮", icon: Eraser, key: "E" },
  fill: { label: "填充", icon: PaintBucket, key: "G" },
  sample: { label: "取色", icon: Pipette, key: "I" },
  select: { label: "矩形选区", icon: SquareDashed, key: "M" },
  move: { label: "移动", icon: Move, key: "V" },
  line: { label: "直线", icon: Minus, key: "L" },
  rect: { label: "矩形", icon: RectangleHorizontal, key: "R" },
  rectFill: { label: "实心矩形", icon: SquareSquare, key: "U" },
  ellipse: { label: "椭圆", icon: Circle, key: "O" },
  ellipseFill: { label: "实心椭圆", icon: CircleDot, key: "F" },
  hand: { label: "平移画布", icon: Hand, key: "H" },
};
type Tool = keyof typeof tools;
const toolIds = Object.keys(tools) as Tool[];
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

type Stroke = { id: number; start: Point; from: Point } & (
  | { tool: "select"; region: Region }
  | { tool: "move"; draft: HTMLCanvasElement; patch: HTMLCanvasElement; region: Region }
  | { tool: PaintTool; draft: HTMLCanvasElement }
);

function regionStyle(region: Region, width: number, height: number) {
  return {
    left: (region.x / width) * 100 + "%",
    top: (region.y / height) * 100 + "%",
    width: (region.width / width) * 100 + "%",
    height: (region.height / height) * 100 + "%",
  };
}

export interface PixelSession {
  blank: boolean;
  drawing: Drawing;
  original: Drawing["layers"];
  past: Drawing[];
  future: Drawing[];
}

interface Props {
  embedded?: {
    sidebar: ReactNode;
    session?: PixelSession;
    remember: (state: PixelSession) => void;
    preview: (canvas: HTMLCanvasElement) => void;
    canSave: boolean;
    save: () => void;
    label: string;
  };
  path?: string;
  source?: string;
  itemPath?: string;
  shared?: number;
  onClose: () => void;
  onSaved: () => void;
  onLeaveForAI?: () => void;
  aiDisabledReason?: string;
}

export function PixelEditor({
  embedded,
  path,
  source,
  itemPath,
  shared = 0,
  onClose,
  onSaved,
  onLeaveForAI = onClose,
  aiDisabledReason,
}: Props) {
  const changeTexture = useProjectStore((s) => s.changeTexture);
  const canvas = useRef<HTMLCanvasElement>(null);
  const thumbnail = useRef<HTMLCanvasElement>(null);
  const stroke = useRef<Stroke | null>(null);
  const [tool, setTool] = useState<Tool>("pencil");
  const [color, setColor] = useState("#34d399");
  const [alpha, setAlpha] = useState(255);
  const [size, setSize] = useState(embedded?.session?.drawing.layers[0]?.image.width ?? 16);
  const [dimensions, setDimensions] = useState({ width: 16, height: 16 });
  const [ready, setReady] = useState(false);
  const [grid, setGrid] = useState(true);
  const [brushSize, setBrushSize] = useState(1);
  const [mirrorX, setMirrorX] = useState(false);
  const [mirrorY, setMirrorY] = useState(false);

  const [recent, setRecent] = useState<string[]>([]);
  const defaultName = path
    ? path
        .split("/")
        .at(-1)
        ?.replace(/\.png$/i, "") + "_copy"
    : "";
  const defaultCopy = !path || shared > 1;
  const [name, setName] = useState(defaultName);
  const [copy, setCopy] = useState(defaultCopy);
  const [error, setError] = useState("");

  const [drawing, setDrawing] = useState<Drawing>(() => ({
    layers: [{ name: "图层 1", visible: true, image: surface(16, 16) }],
    active: 0,
  }));
  const original = useRef(drawing.layers);
  const [past, setPast] = useState<Drawing[]>([]);
  const [future, setFuture] = useState<Drawing[]>([]);
  const [position, setPosition] = useState<Point>();
  const [pending, setPending] = useState<Region>();
  const [clipboard, setClipboard] = useState<{ region: Region; image: HTMLCanvasElement }>();
  const blank = embedded?.session?.blank ?? (!source || source === PLACEHOLDER_PNG_BASE64);
  const { width, height } = dimensions;
  const { layers, active, selection } = drawing;
  const layer = layers[active]!;
  const area = selection ?? { x: 0, y: 0, width, height };
  const marked = pending ?? selection;
  const canRotate = area.width <= height && area.height <= width;
  const rgba = color + alpha.toString(16).padStart(2, "0");
  const brush = { size: brushSize, mirrorX, mirrorY, rgba };
  const dirty = layers !== original.current;
  useUnsavedDraft(dirty);
  const aiDirty =
    dirty ||
    copy !== defaultCopy ||
    name !== defaultName ||
    size !== 16 ||
    !!(stroke.current && stroke.current.tool !== "select");
  const disabledReason = aiDirty ? "存在未保存修改，请先保存贴图。" : aiDisabledReason;
  const view = usePixelView(width, height, tool === "hand", stroke, () => setPosition(undefined));
  const cursor =
    position &&
    !view.grabbing &&
    layer.visible &&
    (tool === "pencil" || tool === "erase") &&
    !stroke.current
      ? brushAreas(position, brush, layer.image, area)
      : [];

  function preview(draft?: HTMLCanvasElement) {
    composite(canvas.current!, drawing, draft);
    const ctx = thumbnail.current!.getContext("2d")!;
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(canvas.current!, 0, 0);
    if (ready) embedded?.preview(canvas.current!);
  }
  useLayoutEffect(() => {
    preview();
    if (ready) embedded?.remember({ blank, drawing, original: original.current, past, future });
  }, [drawing, width, height, ready]);

  function selectColor(value: string) {
    setColor(value.slice(0, 7));
    setAlpha(value.length === 9 ? Number.parseInt(value.slice(7, 9), 16) : 255);
    if (tool !== "fill") setTool("pencil");
    setRecent((list) => [value, ...list.filter((item) => item !== value)].slice(0, 12));
  }
  useEffect(() => {
    const session = embedded?.session;
    if (session && session.drawing.layers[0]!.image.width === size) {
      const { width, height } = session.drawing.layers[0]!.image;
      setDimensions({ width, height });
      original.current = session.original;
      setDrawing(session.drawing);
      setPast(session.past);
      setFuture(session.future);
      setReady(true);
      return;
    }
    function load(w: number, h: number, image?: HTMLImageElement) {
      if (w > 512 || h > 512) {
        setError("像素编辑器支持最大 512 × 512 像素的 PNG。原图已保留。");
        return;
      }
      const base = surface(w, h, image);
      const ctx = base.getContext("2d")!;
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

      original.current = [{ name: image ? "原图" : "图层 1", visible: true, image: base }];
      setDrawing({ layers: original.current, active: 0 });
      setClipboard(undefined);
      view.reset();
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

  function close() {
    if (!dirty || window.confirm("要放弃未保存的绘制内容吗？")) onClose();
  }
  // 已提交的图层画布只读，每次修改只复制当前层，其余图层与历史记录共享。
  function commit(next: Drawing) {
    if (stroke.current || !ready) return;
    setPast((list) => [...list.slice(-29), drawing]);
    setFuture([]);
    setDrawing(next);
  }
  function travel(redo: boolean) {
    const next = (redo ? future : past).at(-1);
    if (!next || stroke.current) return;
    setPast(redo ? [...past, drawing] : past.slice(0, -1));
    setFuture(redo ? future.slice(0, -1) : [...future, drawing]);
    setDrawing(next);
  }
  function select(region?: Region) {
    setDrawing({ ...drawing, selection: region });
  }
  function clear() {
    if (!layer.visible) return;
    const image = surface(width, height, layer.image);
    image.getContext("2d")!.clearRect(area.x, area.y, area.width, area.height);
    commit(withImage(drawing, image));
  }
  function transform(mode: Transform) {
    const { image, destination } = transformArea(layer.image, area, mode);
    commit(withImage(drawing, image, selection && destination));
  }
  function copyPixels() {
    if (layer.visible) setClipboard({ region: area, image: crop(layer.image, area) });
  }
  function paste() {
    if (!clipboard) return;
    const { region } = clipboard;
    const image = surface(width, height);
    image.getContext("2d")!.drawImage(clipboard.image, region.x, region.y);
    const next = layers.slice();
    next.splice(active + 1, 0, { image, visible: true, name: "粘贴图层 " + (layers.length + 1) });
    commit({ layers: next, active: active + 1, selection: region });
    setTool("move");
  }
  function point(e: PointerEvent<HTMLCanvasElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.min(
        width - 1,
        Math.max(0, Math.floor(((e.clientX - rect.left) * width) / rect.width)),
      ),
      y: Math.min(
        height - 1,
        Math.max(0, Math.floor(((e.clientY - rect.top) * height) / rect.height)),
      ),
    };
  }
  function begin(e: PointerEvent<HTMLCanvasElement>) {
    if (!ready || !e.isPrimary || stroke.current || view.grabbing || e.button === 1) return;
    const pos = point(e);
    const selected = e.button === 2 ? "erase" : tool;
    const base = { id: e.pointerId, from: pos, start: pos };
    setPosition(pos);
    if (selected === "sample") {
      const data = e.currentTarget.getContext("2d")!.getImageData(pos.x, pos.y, 1, 1).data;
      setColor("#" + [...data.slice(0, 3)].map((n) => n.toString(16).padStart(2, "0")).join(""));
      setAlpha(data[3] ?? 255);
      setTool("pencil");
      return;
    }
    if (!layer.visible || selected === "hand") return;
    if (selected === "select" && !(selection && contains(selection, pos))) {
      const region = bounds(pos, pos);
      stroke.current = { ...base, tool: "select", region };
      setPending(region);
    } else {
      if (selection && !contains(selection, pos)) return;
      const draft = surface(width, height, layer.image);
      const ctx = draft.getContext("2d")!;
      if (selected === "fill") {
        if (fillArea(ctx, area, pos, rgba)) commit(withImage(drawing, draft));
        return;
      }
      if (selected === "move" || selected === "select") {
        stroke.current = {
          ...base,
          tool: "move",
          draft,
          patch: crop(layer.image, area),
          region: area,
        };
      } else {
        stroke.current = { ...base, tool: selected, draft };
        paint(ctx, selected, pos, pos, brush, area);
        preview(draft);
      }
    }
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function move(e: PointerEvent<HTMLCanvasElement>) {
    if (!e.isPrimary || view.grabbing) return;
    const pos = point(e);
    setPosition(pos);
    const current = stroke.current;
    if (!current || current.id !== e.pointerId) return;
    const { start, from } = current;
    if (pos.x === from.x && pos.y === from.y) return;
    current.from = pos;
    if (current.tool === "select") {
      current.region = bounds(start, pos);
      setPending(current.region);
      return;
    }
    const ctx = current.draft.getContext("2d")!;
    const freehand = current.tool === "pencil" || current.tool === "erase";
    if (!freehand) {
      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(layer.image, 0, 0);
    }
    if (current.tool === "move") {
      current.region = { ...area, x: area.x + pos.x - start.x, y: area.y + pos.y - start.y };
      ctx.clearRect(area.x, area.y, area.width, area.height);
      ctx.drawImage(current.patch, current.region.x, current.region.y);
      if (selection) setPending(current.region);
    } else {
      paint(ctx, current.tool, freehand ? from : start, pos, brush, area);
    }
    preview(current.draft);
  }
  function cancelStroke() {
    stroke.current = null;
    setPending(undefined);
    setPosition(undefined);
    preview();
  }
  function end(e: PointerEvent<HTMLCanvasElement>) {
    const current = stroke.current;
    if (!current || current.id !== e.pointerId) return;
    move(e);
    stroke.current = null;
    setPending(undefined);
    if (current.tool === "select") {
      select(current.region);
    } else if (current.tool === "move") {
      const { x, y } = current.region;
      if (x === area.x && y === area.y) return;
      const clipped = bounds(
        { x: Math.max(0, x), y: Math.max(0, y) },
        { x: Math.min(width, x + area.width) - 1, y: Math.min(height, y + area.height) - 1 },
      );
      commit(withImage(drawing, current.draft, selection && clipped));
    } else {
      commit(withImage(drawing, current.draft));
    }
  }

  useEffect(() => {
    function shortcuts(e: KeyboardEvent) {
      const dialog = e.target instanceof Element ? e.target.closest("dialog") : null;
      if (dialog && dialog !== canvas.current?.closest("dialog")) return;
      if (
        e.altKey ||
        !ready ||
        (e.target instanceof HTMLElement &&
          e.target.closest("input:not([type=range]),select,textarea,[contenteditable=true]"))
      )
        return;
      const key = e.key.toLowerCase();
      if (key === "escape" && (selection || stroke.current)) {
        e.preventDefault();
        if (stroke.current) cancelStroke();
        else select();
        return;
      }
      if (stroke.current || view.dragging) return;
      if (e.ctrlKey || e.metaKey) {
        if (key === "z" || key === "y") travel(key === "y" || e.shiftKey);
        else if (key === "d") select();
        else if (key === "a") select({ x: 0, y: 0, width, height });
        else if (key === "c") copyPixels();
        else if (key === "v") paste();
        else return;
      } else if (key === "delete" && selection) {
        clear();
      } else {
        const next = toolIds.find((id) => tools[id].key === key.toUpperCase());
        if (!next) return;
        setTool(next);
      }
      e.preventDefault();
    }
    window.addEventListener("keydown", shortcuts);
    return () => window.removeEventListener("keydown", shortcuts);
  });
  function save() {
    try {
      if (embedded) return embedded.save();
      const png = canvas.current!.toDataURL("image/png").split(",")[1];
      changeTexture({ itemPath, path: copy ? name.trim() : path!, replace: !copy, png });
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  const content = (
    <>
      <div
        data-pixel-editor
        className="grid min-h-0 flex-1 overflow-y-auto md:grid-cols-[minmax(0,1fr)_19rem] md:grid-rows-[minmax(0,1fr)]"
      >
        <div className="flex min-w-0 flex-col bg-zinc-950 md:overflow-y-auto">
          <div className="flex shrink-0 flex-wrap items-center gap-1 border-b border-ink/8 bg-zinc-900 px-2 py-1.5">
            <IconButton
              icon={Undo2}
              label="撤销"
              shortcut="Ctrl+Z"
              disabled={!past.length}
              onClick={() => travel(false)}
            />
            <IconButton
              icon={Redo2}
              label="重做"
              shortcut="Ctrl+Y"
              disabled={!future.length}
              onClick={() => travel(true)}
            />
            <span className="mx-1 h-5 w-px bg-ink/10" />
            <IconButton
              icon={Copy}
              label={selection ? "复制选区" : "复制当前层图像"}
              shortcut="Ctrl+C"
              disabled={!ready || !layer.visible}
              onClick={copyPixels}
            />
            <IconButton
              icon={ClipboardPaste}
              label="粘贴到新图层"
              shortcut="Ctrl+V"
              disabled={!clipboard}
              onClick={paste}
            />
            <IconButton
              icon={SquareDashedMousePointer}
              label="取消选区"
              shortcut="Esc"
              disabled={!selection}
              onClick={() => select()}
            />
            <span className="mx-1 h-5 w-px bg-ink/10" />
            <IconButton
              icon={FlipHorizontal2}
              label={selection ? "水平翻转选区" : "水平翻转图层"}
              disabled={!layer.visible}
              onClick={() => transform("horizontal")}
            />
            <IconButton
              icon={FlipVertical2}
              label={selection ? "垂直翻转选区" : "垂直翻转图层"}
              disabled={!layer.visible}
              onClick={() => transform("vertical")}
            />
            <IconButton
              icon={RotateCw}
              label={canRotate ? "顺时针旋转 90°" : "旋转后超出画布，请缩小选区"}
              disabled={!layer.visible || !canRotate}
              onClick={() => transform("rotate")}
            />
            <IconButton
              icon={Trash2}
              danger
              label={selection ? "清空选区" : "清空当前图层"}
              disabled={!layer.visible || !ready}
              onClick={clear}
            />
            <div className="ml-auto flex items-center gap-1">
              <label className="flex items-center gap-1 text-xs text-zinc-400">
                笔刷
                <select
                  aria-label="笔刷大小"
                  className="control min-h-8 w-16 px-1 py-1 text-xs"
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
                className="action size-8 min-h-8 px-0 text-lg"
                aria-pressed={mirrorX}
                title="左右镜像绘制"
                aria-label="左右镜像绘制"
                onClick={() => setMirrorX(!mirrorX)}
              >
                ↔
              </button>
              <button
                type="button"
                className="action size-8 min-h-8 px-0 text-lg"
                aria-pressed={mirrorY}
                title="上下镜像绘制"
                aria-label="上下镜像绘制"
                onClick={() => setMirrorY(!mirrorY)}
              >
                ↕
              </button>
              <IconButton
                icon={Grid2X2}
                label="像素网格"
                pressed={grid}
                onClick={() => setGrid(!grid)}
              />
            </div>
          </div>
          <div className="flex min-h-[min(64dvh,29rem)] flex-1 flex-col md:min-h-64 md:flex-row">
            <div className="flex shrink-0 flex-wrap content-start justify-center gap-1 border-ink/8 border-b bg-zinc-900 p-1.5 md:grid md:grid-cols-2 md:border-r md:border-b-0">
              {toolIds.map((id) => {
                const { icon, label, key } = tools[id];
                return (
                  <IconButton
                    key={id}
                    icon={icon}
                    label={label}
                    shortcut={key}
                    pressed={tool === id}
                    onClick={() => setTool(id)}
                  />
                );
              })}
            </div>
            <div
              ref={view.viewport}
              {...view.handlers}
              className="relative min-h-0 min-w-0 flex-1 touch-none select-none overflow-hidden"
              onContextMenu={(e) => e.preventDefault()}
              style={{ cursor: view.dragging ? "grabbing" : view.grabbing ? "grab" : "default" }}
            >
              <div
                className="alpha-board absolute overflow-hidden ring-1 ring-ink/20"
                style={view.style}
              >
                <canvas
                  ref={canvas}
                  width={width}
                  height={height}
                  tabIndex={0}
                  aria-label="像素画布"
                  className="block size-full touch-none [image-rendering:pixelated]"
                  style={{
                    cursor: view.grabbing
                      ? "inherit"
                      : !layer.visible && tool !== "sample"
                        ? "not-allowed"
                        : tool === "move" ||
                            (tool === "select" &&
                              selection &&
                              position &&
                              contains(selection, position))
                          ? "move"
                          : "crosshair",
                  }}
                  onPointerDown={begin}
                  onPointerMove={move}
                  onPointerLeave={() => setPosition(undefined)}
                  onLostPointerCapture={() => {
                    if (stroke.current) cancelStroke();
                  }}
                  onPointerUp={end}
                  onPointerCancel={cancelStroke}
                />
                {grid && view.scale >= 5 && (
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{
                      backgroundImage:
                        "linear-gradient(to right,#ffffff20 1px,transparent 1px),linear-gradient(to bottom,#ffffff20 1px,transparent 1px)",
                      backgroundSize: 100 / width + "% " + 100 / height + "%",
                    }}
                  />
                )}
                {cursor.map((part, index) => (
                  <div
                    key={index}
                    className="pointer-events-none absolute border border-white shadow-[0_0_0_1px_#000a,inset_0_0_0_1px_#0006]"
                    style={{
                      ...regionStyle(part, width, height),
                      backgroundColor: tool === "erase" ? "transparent" : color + "45",
                    }}
                  />
                ))}
                {marked && (
                  <div
                    className="pointer-events-none absolute border border-dashed border-white shadow-[0_0_0_1px_#000,inset_0_0_0_1px_#0006,0_0_0_9999px_#0003]"
                    style={regionStyle(marked, width, height)}
                  />
                )}
              </div>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-t border-ink/8 px-3 py-1.5 text-xs text-zinc-400">
            <span className="flex items-center gap-1.5 text-zinc-200">
              <span
                className="size-3 rounded-sm border border-ink/20"
                style={{ backgroundColor: rgba }}
              />
              {view.grabbing ? "平移" : tools[tool].label}
            </span>
            <span>
              {width} × {height} px
            </span>
            <span className="tabular-nums">
              {position ? "X " + position.x + "  Y " + position.y : ""}
            </span>
            {marked && (
              <span className="text-emerald-300">
                选区 {marked.width} × {marked.height}
              </span>
            )}
            <div className="ml-auto flex items-center gap-1">
              <IconButton
                icon={ZoomOut}
                label="缩小画布"
                disabled={view.zoom <= 0.5}
                onClick={() => view.zoomTo(view.zoom - 0.25)}
              />
              <input
                aria-label="画布缩放"
                type="range"
                min=".5"
                max="8"
                step=".25"
                className="w-16 accent-emerald-400"
                value={view.zoom}
                onChange={(e) => view.zoomTo(Number(e.target.value))}
              />
              <IconButton
                icon={ZoomIn}
                label="放大画布"
                disabled={view.zoom >= 8}
                onClick={() => view.zoomTo(view.zoom + 0.25)}
              />
              <span className="w-10 text-center tabular-nums">{Math.round(view.zoom * 100)}%</span>
              <IconButton icon={Maximize} label="适应窗口并居中" onClick={view.reset} />
            </div>
          </div>
          <div className="shrink-0 px-3 pb-2 text-xs leading-5 text-zinc-400">
            {!layer.visible ? (
              <span className="text-amber-200">当前图层已隐藏，请点亮眼睛图标后再编辑。</span>
            ) : tool === "select" ? (
              "拖出矩形选区，拖动选区内部移动像素 · Esc 取消选区"
            ) : tool === "move" ? (
              "拖动移动" +
              (selection ? "选区" : "当前图层") +
              "，超出画布的像素会被裁切 · Ctrl+Z 撤销"
            ) : selection ? (
              "仅编辑选区 · Ctrl+C 复制 · Ctrl+V 粘贴为新图层 · Esc 取消选区"
            ) : (
              "滚轮缩放 · 空格加拖动或中键平移 · 右键擦除"
            )}
          </div>
        </div>
        <div className="min-w-0 space-y-4 border-ink/8 p-3 md:overflow-y-auto md:border-l">
          {embedded?.sidebar}
          <div className="flex items-center gap-3">
            <div className="alpha-board grid size-16 shrink-0 place-items-center rounded-lg">
              <canvas
                ref={thumbnail}
                width={width}
                height={height}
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
                <p className="break-all text-xs">
                  {path?.split("/").at(-1) ?? `${width} × ${height}`}
                </p>
              )}
            </div>
          </div>
          <PixelLayers
            drawing={drawing}
            commit={commit}
            select={(index) => {
              if (!stroke.current && index !== active) setDrawing({ layers, active: index });
            }}
          />
          <div className="space-y-3 border-t border-ink/8 pt-3">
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
            <div className="grid grid-cols-8 gap-2 max-[360px]:grid-cols-6">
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
          </div>
          {!embedded && (
            <div className="space-y-3 border-t border-ink/8 pt-3">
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
          )}
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-ink/8 p-3">
        {error && (
          <p role="alert" className="mr-auto text-sm text-red-300">
            {error}
          </p>
        )}
        {!embedded && (
          <EditorAI
            kind="texture"
            path={path}
            detail={
              path
                ? undefined
                : "新建 PNG 贴图 · 输出目录 RP/textures/items/" +
                  (itemPath ? " · 绑定 " + itemPath : "")
            }
            disabledReason={disabledReason}
            onLeave={() => {
              if (!disabledReason && !stroke.current) onLeaveForAI();
            }}
          />
        )}
        <button type="button" className="action" onClick={embedded ? onClose : close}>
          取消
        </button>
        <button
          type="button"
          className="action primary"
          data-editor-save
          disabled={embedded ? !embedded.canSave : !ready || (copy ? !name.trim() : !dirty)}
          onClick={save}
        >
          {embedded ? embedded.label : copy ? (itemPath ? "保存并使用" : "保存新图") : "更新原图"}
        </button>
      </div>
    </>
  );
  return embedded ? (
    content
  ) : (
    <Panel title={path ? "编辑贴图" : "新建贴图"} layout="editor" onClose={close}>
      {content}
    </Panel>
  );
}
