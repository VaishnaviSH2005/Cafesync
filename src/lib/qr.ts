/**
 * Every QR code CafeSync makes carries the CafeSync watermark in its centre. It is drawn into the
 * image itself, so it is there on screen, in downloads and in print. Error correction is "H"
 * (30% of the code can be hidden), and the watermark covers far less than that.
 */
import { PNG } from "pngjs";
import QRCode from "qrcode";

// 5×7 letters, one number per row, left pixel = 16.
const FONT: Record<string, number[]> = {
  C: [14, 17, 16, 16, 16, 17, 14],
  a: [0, 0, 14, 1, 15, 17, 15],
  f: [6, 9, 8, 28, 8, 8, 8],
  e: [0, 0, 14, 17, 31, 16, 14],
  S: [15, 16, 16, 14, 1, 1, 30],
  y: [0, 0, 17, 17, 15, 1, 14],
  n: [0, 0, 22, 25, 17, 17, 17],
  c: [0, 0, 14, 16, 16, 17, 14],
};
export const WATERMARK = "CafeSync";

export interface QrStyle { margin?: number; width?: number; dark?: string; light?: string }
interface Rect { x: number; y: number; w: number; h: number; ink: boolean }

/** The picture as rectangles in pixels: the code's modules, then a clear patch, then the letters. */
function layout(text: string, { margin = 2, width = 480 }: QrStyle) {
  const { modules } = QRCode.create(text, { errorCorrectionLevel: "H" });
  const cell = Math.max(4, Math.floor(width / (modules.size + margin * 2)));
  const size = (modules.size + margin * 2) * cell;
  const rects: Rect[] = [];
  for (let row = 0; row < modules.size; row++)
    for (let col = 0; col < modules.size; col++)
      if (modules.get(row, col)) rects.push({ x: (col + margin) * cell, y: (row + margin) * cell, w: cell, h: cell, ink: true });

  const columns = WATERMARK.length * 6 - 1;
  const dot = Math.max(1, Math.floor((modules.size * cell * 0.6) / (columns + 4)));
  const left = Math.round((size - columns * dot) / 2), top = Math.round((size - 7 * dot) / 2);
  rects.push({ x: left - 2 * dot, y: top - 2 * dot, w: (columns + 4) * dot, h: 11 * dot, ink: false });
  [...WATERMARK].forEach((letter, i) =>
    FONT[letter].forEach((bits, y) => {
      for (let x = 0; x < 5; x++) if (bits & (16 >> x)) rects.push({ x: left + (i * 6 + x) * dot, y: top + y * dot, w: dot, h: dot, ink: true });
    }),
  );
  return { size, rects };
}

export function qrSvg(text: string, style: QrStyle = {}): string {
  const { dark = "#000000", light = "#ffffff" } = style;
  const { size, rects } = layout(text, style);
  const path = (r: Rect) => `M${r.x} ${r.y}h${r.w}v${r.h}h-${r.w}z`;
  const patch = rects.findIndex((r) => !r.ink);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges"><path fill="${light}" d="M0 0h${size}v${size}H0z"/><path fill="${dark}" d="${rects.slice(0, patch).map(path).join("")}"/><path fill="${light}" d="${path(rects[patch])}"/><path fill="${dark}" d="${rects.slice(patch + 1).map(path).join("")}"/></svg>`;
}

export function qrPng(text: string, style: QrStyle = {}): Buffer {
  const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const dark = rgb(style.dark ?? "#000000"), light = rgb(style.light ?? "#ffffff");
  const { size, rects } = layout(text, style);
  const png = new PNG({ width: size, height: size });
  const fill = ({ x, y, w, h }: Rect | Omit<Rect, "ink">, [r, g, b]: number[]) => {
    for (let py = y; py < y + h; py++)
      for (let px = x; px < x + w; px++) png.data.set([r, g, b, 255], (py * size + px) * 4);
  };
  fill({ x: 0, y: 0, w: size, h: size }, light);
  for (const r of rects) fill(r, r.ink ? dark : light);
  return PNG.sync.write(png);
}

export const qrDataUrl = (text: string, style: QrStyle = {}) => `data:image/png;base64,${qrPng(text, style).toString("base64")}`;
