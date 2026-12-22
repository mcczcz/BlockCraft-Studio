import { PNG } from "pngjs";
import {
  bindItemTexture,
  PLACEHOLDER_PNG_BASE64,
  type VirtualFileSystem,
} from "@mc-studio/bedrock";
import { z } from "zod";

export const drawing = z.object({
  path: z
    .string()
    .regex(/^RP\/textures\/(?:[\w.-]+\/)*[\w.-]+\.png$/)
    .describe("PNG path, e.g. RP/textures/items/ruby.png"),
  itemPath: z
    .string()
    .optional()
    .describe("Existing BP/items/*.json to bind, omit for standalone textures"),
  palette: z
    .array(z.string())
    .max(36)
    .describe(
      "Hex #RRGGBB or #RRGGBBAA. Symbols 0..9 then A..Z index this palette. Dot is transparent.",
    ),
  rows: z
    .array(z.string().max(64))
    .max(64)
    .describe(
      "Square 16, 32 or 64 pixel grid. Each row has exactly that many characters. Use . for transparent, 0 for outline, 1,2,... for fill and shading.",
    ),
  replace: z
    .boolean()
    .optional()
    .describe(
      "Only for explicitly redrawing an existing non-placeholder PNG after checking references",
    ),
});

function colorBytes(hex: string) {
  if (!/^#[\da-f]{6}([\da-f]{2})?$/i.test(hex))
    throw new Error("颜色格式应为 #RRGGBB 或 #RRGGBBAA。");
  return Buffer.from(hex.slice(1) + (hex.length === 7 ? "ff" : ""), "hex");
}

function openTexture(vfs: VirtualFileSystem, path: string) {
  const file = vfs.getEntry(path);
  if (file?.kind !== "binary") throw new Error("找不到 PNG 贴图。");
  if (file.base64 === PLACEHOLDER_PNG_BASE64)
    throw new Error("这是占位图，请使用 draw_texture 绘制。");
  const data = Buffer.from(file.base64, "base64");
  if (data.length < 24 || data.readUInt32BE(16) > 512 || data.readUInt32BE(20) > 512)
    throw new Error("仅支持读取宽高不超过 512 像素的 PNG 贴图。");
  return PNG.sync.read(data);
}

export function inspectTexture(vfs: VirtualFileSystem, path: string) {
  const { width, height, data } = openTexture(vfs, path);
  const palette: string[] = [];
  const indices = new Map<string, number>();
  const rows: string[] = [];
  let visible = 0;
  for (let y = 0; y < height; y++) {
    let row = "";
    for (let x = 0; x < width; x++) {
      const index = (y * width + x) * 4;
      if (!data[index + 3]) {
        row += ".";
        continue;
      }
      visible++;
      const hex = "#" + data.toString("hex", index, index + 4);
      if (!indices.has(hex) && palette.length < 36) {
        indices.set(hex, palette.length);
        palette.push(hex);
      }
      row += indices.get(hex)?.toString(36).toUpperCase() ?? "?";
    }
    rows.push(row);
  }
  return {
    width,
    height,
    visible,
    palette,
    rows: width <= 64 && height <= 64 ? rows : undefined,
    note: "0–9 和 A–Z 对应调色板，. 为透明，? 为其他颜色。超过 64 像素不返回网格。",
  };
}

export const texturePath = z.string().regex(/^RP\/textures\/(?:[\w.-]+\/)*[\w.-]+\.png$/);
const coord = z.number().int().nonnegative();
export const retouch = z.object({
  path: texturePath,
  colors: z
    .array(z.object({ from: z.string(), to: z.string() }))
    .max(36)
    .optional()
    .describe("Exact RGBA palette replacements, e.g. #ff0000ff to #0000ffff."),
  pixels: z
    .array(z.object({ x: coord, y: coord, color: z.string() }))
    .max(512)
    .optional()
    .describe("Individual pixels after palette changes, origin top left (0,0). #00000000 erases."),
});
export function retouchTexture(
  vfs: VirtualFileSystem,
  { path, colors = [], pixels = [] }: z.infer<typeof retouch>,
) {
  const png = openTexture(vfs, path);
  const replacements = new Map(
    colors.map(({ from, to }) => [colorBytes(from).readUInt32BE(), colorBytes(to)]),
  );
  const data = png.data;
  if (replacements.size)
    for (let i = 0; i < data.length; i += 4) replacements.get(data.readUInt32BE(i))?.copy(data, i);
  for (const { x, y, color } of pixels) {
    if (x >= png.width || y >= png.height)
      throw new Error("坐标超出贴图范围 " + png.width + "×" + png.height);
    colorBytes(color).copy(data, (y * png.width + x) * 4);
  }
  if (!colors.length && !pixels.length) throw new Error("请提供颜色或像素修改。");
  vfs.writeBinary(path, PNG.sync.write(png));
  return { ok: true, path, width: png.width, height: png.height };
}

export function drawTexture(
  vfs: VirtualFileSystem,
  namespace: string,
  input: z.infer<typeof drawing>,
) {
  const { path, itemPath, palette, rows, replace } = input;
  const old = vfs.getEntry(path);
  if (old && (old.kind !== "binary" || (!replace && old.base64 !== PLACEHOLDER_PNG_BASE64)))
    throw new Error("贴图已存在。请另选路径，或在确认要重绘原图后设置 replace。");
  const size = rows.length;
  if (![16, 32, 64].includes(size)) throw new Error("请绘制 16、32 或 64 行正方形像素画。");
  const colors = palette.map(colorBytes);
  const png = new PNG({ width: size, height: size });
  png.data.fill(0);
  let visible = 0;
  for (const [y, row] of rows.entries()) {
    if (row.length !== size)
      throw new Error("第 " + (y + 1) + " 行有 " + row.length + " 格，应该为 " + size + " 格。");
    for (let x = 0; x < size; x++) {
      const symbol = row[x]!;
      if (symbol === ".") continue;
      const color = colors[Number.parseInt(symbol, 36)];
      if (!color)
        throw new Error(
          "第 " + (y + 1) + " 行第 " + (x + 1) + " 列的颜色 " + symbol + " 未在调色板定义。",
        );
      color.copy(png.data, (y * size + x) * 4);
      if (color[3]) visible++;
    }
  }
  if (!visible) throw new Error("贴图完全透明，请检查调色板和像素。");
  vfs.writeBinary(path, PNG.sync.write(png));
  if (itemPath) bindItemTexture(vfs, namespace, itemPath, path);
  return { ok: true, path, itemPath, size, visiblePixels: visible };
}
