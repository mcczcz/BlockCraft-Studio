export type Point = { x: number; y: number };
export type Region = Point & { width: number; height: number };
export type Layer = { name: string; visible: boolean; image: HTMLCanvasElement };
export type Drawing = { layers: Layer[]; active: number; selection?: Region };
export type Brush = { size: number; mirrorX: boolean; mirrorY: boolean; rgba: string };
export type PaintTool =
  | "pencil"
  | "erase"
  | "line"
  | "rect"
  | "rectFill"
  | "ellipse"
  | "ellipseFill";
export type Transform = "horizontal" | "vertical" | "rotate";

export function surface(width: number, height: number, source?: CanvasImageSource) {
  const image = document.createElement("canvas");
  image.width = width;
  image.height = height;
  if (source) image.getContext("2d")!.drawImage(source, 0, 0);
  return image;
}

export function bounds(a: Point, b: Point): Region {
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    width: Math.abs(a.x - b.x) + 1,
    height: Math.abs(a.y - b.y) + 1,
  };
}

export function contains(area: Region, point: Point) {
  return (
    point.x >= area.x &&
    point.x < area.x + area.width &&
    point.y >= area.y &&
    point.y < area.y + area.height
  );
}

export function crop(image: HTMLCanvasElement, area: Region) {
  const result = surface(area.width, area.height);
  result.getContext("2d")!.drawImage(image, -area.x, -area.y);
  return result;
}

export function composite(target: HTMLCanvasElement, drawing: Drawing, draft?: HTMLCanvasElement) {
  const ctx = target.getContext("2d")!;
  ctx.clearRect(0, 0, target.width, target.height);
  drawing.layers.forEach((layer, index) => {
    if (layer.visible) ctx.drawImage(index === drawing.active && draft ? draft : layer.image, 0, 0);
  });
}

export function withImage(
  drawing: Drawing,
  image: HTMLCanvasElement,
  selection = drawing.selection,
) {
  const layers = drawing.layers.slice();
  layers[drawing.active] = { ...layers[drawing.active]!, image };
  return { ...drawing, layers, selection };
}

export function transformArea(image: HTMLCanvasElement, area: Region, mode: Transform) {
  const { x, y, width, height } = area;
  const result = surface(image.width, image.height, image);
  const ctx = result.getContext("2d")!;
  ctx.clearRect(x, y, width, height);
  let destination = area;
  if (mode === "rotate") {
    destination = {
      x: Math.max(0, Math.min(image.width - height, x + Math.floor((width - height) / 2))),
      y: Math.max(0, Math.min(image.height - width, y + Math.ceil((height - width) / 2))),
      width: height,
      height: width,
    };
    ctx.translate(destination.x + height, destination.y);
    ctx.rotate(Math.PI / 2);
  } else {
    const horizontal = mode === "horizontal";
    ctx.translate(horizontal ? x + width : x, horizontal ? y : y + height);
    ctx.scale(horizontal ? -1 : 1, horizontal ? 1 : -1);
  }
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(image, x, y, width, height, 0, 0, width, height);
  return { image: result, destination };
}

export function fillArea(ctx: CanvasRenderingContext2D, area: Region, point: Point, color: string) {
  const { x, y, width, height } = area;
  const image = ctx.getImageData(x, y, width, height);
  const index = (point.y - y) * width + point.x - x;
  const values = new Uint32Array(image.data.buffer);
  const old = values[index];
  const rgba = new Uint8Array([1, 3, 5, 7].map((i) => Number.parseInt(color.slice(i, i + 2), 16)));
  const next = new Uint32Array(rgba.buffer)[0]!;
  if (old === next) return false;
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
  ctx.putImageData(image, x, y);
  return true;
}

export function brushAreas(point: Point, brush: Brush, image: HTMLCanvasElement, clip: Region) {
  const { size, mirrorX, mirrorY } = brush;
  const left = point.x - Math.floor(size / 2);
  const top = point.y - Math.floor(size / 2);
  const regions: Region[] = [];
  for (const x of mirrorX ? [left, image.width - left - size] : [left]) {
    for (const y of mirrorY ? [top, image.height - top - size] : [top]) {
      const l = Math.max(x, clip.x),
        t = Math.max(y, clip.y);
      const r = Math.min(x + size, clip.x + clip.width),
        b = Math.min(y + size, clip.y + clip.height);
      if (r > l && b > t) regions.push({ x: l, y: t, width: r - l, height: b - t });
    }
  }
  return regions;
}

export function paint(
  ctx: CanvasRenderingContext2D,
  tool: PaintTool,
  from: Point,
  to: Point,
  brush: Brush,
  clip: Region,
) {
  ctx.fillStyle = brush.rgba;
  function stamp(x: number, y: number) {
    for (const area of brushAreas({ x, y }, brush, ctx.canvas, clip)) {
      ctx.clearRect(area.x, area.y, area.width, area.height);
      if (tool !== "erase") ctx.fillRect(area.x, area.y, area.width, area.height);
    }
  }
  if (tool === "line" || tool === "pencil" || tool === "erase") {
    const steps = Math.max(Math.abs(to.x - from.x), Math.abs(to.y - from.y), 1);
    for (let i = 0; i <= steps; i++) {
      stamp(
        Math.round(from.x + ((to.x - from.x) * i) / steps),
        Math.round(from.y + ((to.y - from.y) * i) / steps),
      );
    }
    return;
  }
  const { x: left, y: top, width, height } = bounds(from, to);
  const right = left + width - 1,
    bottom = top + height - 1;
  const rx = Math.max((width - 1) / 2, 0.5),
    ry = Math.max((height - 1) / 2, 0.5);
  const cx = (left + right) / 2,
    cy = (top + bottom) / 2;
  const band = brush.size / Math.max(1, Math.min(rx, ry));
  for (let y = top; y <= bottom; y++) {
    for (let x = left; x <= right; x++) {
      if (tool === "rect" || tool === "rectFill") {
        if (tool === "rectFill" || x === left || x === right || y === top || y === bottom)
          stamp(x, y);
      } else {
        const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
        if (d <= 1 && (tool === "ellipseFill" || rx <= 1 || ry <= 1 || d >= (1 - band) ** 2))
          stamp(x, y);
      }
    }
  }
}
