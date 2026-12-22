import {
  ArrowDown,
  ArrowUp,
  Copy,
  Eye,
  EyeOff,
  Layers,
  Merge,
  Plus,
  Trash2,
  type LucideIcon,
} from "lucide-react";
import { useLayoutEffect, useRef } from "react";
import { surface, type Drawing, type Layer } from "./pixelDrawing.js";

export function IconButton({
  icon: Icon,
  label,
  shortcut,
  pressed,
  disabled,
  onClick,
  danger,
}: {
  icon: LucideIcon;
  label: string;
  shortcut?: string;
  pressed?: boolean;
  disabled?: boolean;
  onClick: () => void;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      className={"action size-8 min-h-8 px-0 disabled:opacity-30 " + (danger ? "danger" : "")}
      title={label + (shortcut ? " (" + shortcut + ")" : "")}
      aria-label={label}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
    >
      <Icon size={16} />
    </button>
  );
}

function LayerPreview({ image }: { image: HTMLCanvasElement }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const node = ref.current!;
    node.width = image.width;
    node.height = image.height;
    node.getContext("2d")!.drawImage(image, 0, 0);
  }, [image]);
  return (
    <span className="alpha-board grid size-8 shrink-0 place-items-center overflow-hidden rounded">
      <canvas ref={ref} className="size-full object-contain [image-rendering:pixelated]" />
    </span>
  );
}

export function PixelLayers({
  drawing,
  select,
  commit,
}: {
  drawing: Drawing;
  select: (index: number) => void;
  commit: (next: Drawing) => void;
}) {
  const { layers, active } = drawing;
  const current = layers[active]!;
  const below = layers[active - 1];
  function insert(layer: Layer) {
    const next = layers.slice();
    next.splice(active + 1, 0, layer);
    commit({ layers: next, active: active + 1 });
  }
  function reorder(index: number) {
    const next = layers.slice();
    next.splice(active, 1);
    next.splice(index, 0, current);
    commit({ ...drawing, layers: next, active: index });
  }
  function merge() {
    if (!below) return;
    const image = surface(below.image.width, below.image.height, below.image);
    image.getContext("2d")!.drawImage(current.image, 0, 0);
    const next = layers.slice();
    next.splice(active - 1, 2, { ...below, image });
    commit({ layers: next, active: active - 1 });
  }
  return (
    <section className="space-y-2 border-t border-ink/8 pt-3">
      <div className="flex items-center gap-1 text-xs">
        <Layers size={14} /> 图层 <span className="text-zinc-400">{layers.length}</span>
        <div className="ml-auto flex">
          <IconButton
            label="新建透明图层"
            icon={Plus}
            onClick={() =>
              insert({
                image: surface(current.image.width, current.image.height),
                visible: true,
                name: "图层 " + (layers.length + 1),
              })
            }
          />
          <IconButton
            label="复制图层"
            icon={Copy}
            onClick={() => insert({ ...current, name: current.name + " 副本", visible: true })}
          />
          <IconButton
            label="上移图层"
            icon={ArrowUp}
            disabled={active === layers.length - 1}
            onClick={() => reorder(active + 1)}
          />
          <IconButton
            label="下移图层"
            icon={ArrowDown}
            disabled={!active}
            onClick={() => reorder(active - 1)}
          />
          <IconButton
            label="向下合并可见图层"
            icon={Merge}
            disabled={!below?.visible || !current.visible}
            onClick={merge}
          />
          <IconButton
            label="删除图层"
            icon={Trash2}
            danger
            disabled={layers.length === 1}
            onClick={() =>
              commit({
                layers: layers.filter((_, i) => i !== active),
                active: Math.max(0, active - 1),
              })
            }
          />
        </div>
      </div>
      <div className="max-h-44 space-y-1 overflow-y-auto">
        {layers
          .map((layer, i) => (
            <div
              key={i}
              className={
                "flex items-center gap-1 rounded-lg border p-1 " +
                (active === i
                  ? "border-emerald-400/50 bg-emerald-400/10"
                  : "border-ink/8 bg-zinc-950/60")
              }
            >
              <IconButton
                icon={layer.visible ? Eye : EyeOff}
                label={(layer.visible ? "隐藏" : "显示") + layer.name}
                onClick={() =>
                  commit({
                    ...drawing,
                    layers: layers.map((item, index) =>
                      index === i ? { ...item, visible: !item.visible } : item,
                    ),
                  })
                }
              />
              <button
                type="button"
                className="flex min-w-0 flex-1 items-center gap-2 text-xs"
                aria-pressed={active === i}
                onClick={() => select(i)}
              >
                <LayerPreview image={layer.image} />
                <span className="truncate">{layer.name}</span>
              </button>
            </div>
          ))
          .reverse()}
      </div>
      <p className="text-xs leading-5 text-zinc-400">
        仅本次编辑保留分层，保存为 PNG 时合并可见图层。
      </p>
    </section>
  );
}
