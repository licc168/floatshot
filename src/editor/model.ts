import { normalize, type Rect } from "../lib/selection.ts";
import { appendStrokePoint } from "../lib/stroke.ts";

export { appendStrokePoint };

export type Point = { x: number; y: number };
export type MosaicMode = "pixelate" | "blur" | "solid";
export type MosaicShape = "rect" | "brush";
export type TextBgStyle = "none" | "solid" | "frosted";

export type Layer =
  | { id: string; type: "rect"; x: number; y: number; w: number; h: number; color: string; thickness: number; filled: boolean; translucent?: boolean }
  | { id: string; type: "ellipse"; x: number; y: number; w: number; h: number; color: string; thickness: number; filled: boolean; translucent?: boolean }
  | { id: string; type: "arrow"; x1: number; y1: number; x2: number; y2: number; color: string; thickness: number }
  | { id: string; type: "brush"; points: Point[]; color: string; thickness: number }
  | { id: string; type: "mosaic"; points: Point[]; radius: number; block: number; shape?: MosaicShape; mode?: MosaicMode; x?: number; y?: number; w?: number; h?: number; color?: string }
  | { id: string; type: "highlight"; x: number; y: number; w: number; h: number; ellipse: boolean; color?: string }
  | { id: string; type: "spotlight"; x: number; y: number; w: number; h: number }
  | { id: string; type: "text"; x: number; y: number; text: string; color: string; size: number; bg?: TextBgStyle; shadow?: boolean }
  | { id: string; type: "number"; x: number; y: number; n: number; color: string }
  | { id: string; type: "watermark"; text: string; color: string; size: number };

export const COLORS = ["#ef4444", "#f97316", "#facc15", "#22c55e", "#3b82f6", "#a855f7", "#ffffff", "#111827"];
export const MIN_FONT = 14;
export const MAX_FONT = 72;

function textBox(text: string, size: number): { w: number; h: number } {
  const lines = text.split("\n");
  let width = 0;
  for (const line of lines) {
    let lineWidth = 0;
    for (const ch of line) {
      const code = ch.codePointAt(0) ?? 0;
      if (ch === " " || ch === "\t") lineWidth += size * 0.34;
      else if (code > 255) lineWidth += size;
      else lineWidth += size * 0.6;
    }
    width = Math.max(width, lineWidth);
  }
  const height = Math.max(size, (Math.max(lines.length, 1) - 1) * size * 1.25 + size);
  return { w: Math.max(size * 0.6, width + size * 0.25), h: height };
}

let sequence = 0;
export function uid(): string {
  sequence += 1;
  return `l${Date.now().toString(36)}${sequence}`;
}

export function layerBounds(layer: Layer): Rect {
  switch (layer.type) {
    case "rect":
    case "ellipse":
    case "highlight":
    case "spotlight":
      return { x: layer.x, y: layer.y, w: layer.w, h: layer.h };
    case "arrow":
      return normalize(layer.x1, layer.y1, layer.x2, layer.y2);
    case "brush":
      return pointsBounds(layer.points, layer.thickness);
    case "mosaic":
      if (layer.shape === "rect" && layer.x != null && layer.y != null && layer.w != null && layer.h != null) {
        return { x: layer.x, y: layer.y, w: layer.w, h: layer.h };
      }
      return pointsBounds(layer.points, layer.radius);
    case "text": {
      const box = textBox(layer.text, layer.size);
      return { x: layer.x, y: layer.y, w: box.w, h: box.h };
    }
    case "number":
      return { x: layer.x - 16, y: layer.y - 16, w: 32, h: 32 };
    case "watermark":
      return { x: 0, y: 0, w: 0, h: 0 };
  }
}

function pointsBounds(points: Point[], pad: number): Rect {
  if (points.length === 0) return { x: 0, y: 0, w: 0, h: 0 };
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  const x = Math.min(...xs) - pad;
  const y = Math.min(...ys) - pad;
  return { x, y, w: Math.max(...xs) - x + pad, h: Math.max(...ys) - y + pad };
}

export function moveLayer(layer: Layer, dx: number, dy: number): Layer {
  switch (layer.type) {
    case "rect":
    case "ellipse":
    case "highlight":
    case "spotlight":
      return { ...layer, x: layer.x + dx, y: layer.y + dy };
    case "arrow":
      return { ...layer, x1: layer.x1 + dx, y1: layer.y1 + dy, x2: layer.x2 + dx, y2: layer.y2 + dy };
    case "brush":
      return { ...layer, points: layer.points.map((point) => ({ x: point.x + dx, y: point.y + dy })) };
    case "mosaic":
      if (layer.shape === "rect" && layer.x != null && layer.y != null) {
        return { ...layer, x: layer.x + dx, y: layer.y + dy };
      }
      return { ...layer, points: layer.points.map((point) => ({ x: point.x + dx, y: point.y + dy })) };
    case "text":
    case "number":
      return { ...layer, x: layer.x + dx, y: layer.y + dy };
    case "watermark":
      return layer;
  }
}

function pointToSegmentDistSq(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  const t = lenSq === 0 ? 0 : Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  const qx = x1 + t * dx - px;
  const qy = y1 + t * dy - py;
  return qx * qx + qy * qy;
}

export function hitTest(layers: Layer[], x: number, y: number): string | null {
  for (let index = layers.length - 1; index >= 0; index -= 1) {
    const layer = layers[index];
    if (layer.type === "watermark") continue;
    if (layer.type === "arrow") {
      const tol = Math.max(10, layer.thickness * 2.5);
      if (pointToSegmentDistSq(x, y, layer.x1, layer.y1, layer.x2, layer.y2) <= tol * tol) {
        return layer.id;
      }
      continue;
    }
    const box = layerBounds(layer);
    const pad = layer.type === "brush" || layer.type === "text" ? 8 : 0;
    if (x >= box.x - pad && y >= box.y - pad && x <= box.x + box.w + pad && y <= box.y + box.h + pad) {
      return layer.id;
    }
  }
  return null;
}

export function resizeTextLayer(layer: Extract<Layer, { type: "text" }>, box: Rect, handle: string): Extract<Layer, { type: "text" }> {
  const old = layerBounds(layer);
  const vertical = handle.includes("n") || handle.includes("s");
  const ratioSource = vertical ? old.h : old.w;
  const nextSpan = vertical ? box.h : box.w;
  const ratio = ratioSource > 0 ? nextSpan / ratioSource : 1;
  const size = Math.min(MAX_FONT, Math.max(MIN_FONT, Math.round(layer.size * ratio)));
  const next = textBox(layer.text, size);
  let x = layer.x;
  let y = layer.y;
  if (handle.includes("n")) y = layer.y + old.h - next.h;
  if (handle.includes("w")) x = layer.x + old.w - next.w;
  return { ...layer, x, y, size };
}

export function resizeBox(box: Rect, handle: string, x: number, y: number): Rect {
  let x0 = box.x;
  let y0 = box.y;
  let x1 = box.x + box.w;
  let y1 = box.y + box.h;
  if (handle.includes("n")) y0 = y;
  if (handle.includes("s")) y1 = y;
  if (handle.includes("w")) x0 = x;
  if (handle.includes("e")) x1 = x;
  const next = normalize(x0, y0, x1, y1);
  return { ...next, w: Math.max(4, next.w), h: Math.max(4, next.h) };
}

export function rotatePoint(x: number, y: number, height: number): Point {
  return { x: height - y, y: x };
}

export function rotateLayer(layer: Layer, _width: number, height: number): Layer {
  const map = (x: number, y: number) => rotatePoint(x, y, height);
  switch (layer.type) {
    case "rect":
    case "ellipse":
    case "highlight":
    case "spotlight": {
      const corners = [map(layer.x, layer.y), map(layer.x + layer.w, layer.y), map(layer.x, layer.y + layer.h), map(layer.x + layer.w, layer.y + layer.h)];
      const xs = corners.map((point) => point.x);
      const ys = corners.map((point) => point.y);
      return { ...layer, x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
    }
    case "arrow": {
      const start = map(layer.x1, layer.y1);
      const end = map(layer.x2, layer.y2);
      return { ...layer, x1: start.x, y1: start.y, x2: end.x, y2: end.y };
    }
    case "brush":
      return { ...layer, points: layer.points.map((point) => map(point.x, point.y)) };
    case "mosaic":
      if (layer.shape === "rect" && layer.x != null && layer.y != null && layer.w != null && layer.h != null) {
        const corners = [map(layer.x, layer.y), map(layer.x + layer.w, layer.y), map(layer.x, layer.y + layer.h), map(layer.x + layer.w, layer.y + layer.h)];
        const xs = corners.map((point) => point.x);
        const ys = corners.map((point) => point.y);
        return { ...layer, x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
      }
      return { ...layer, points: layer.points.map((point) => map(point.x, point.y)) };
    case "text":
    case "number": {
      const point = map(layer.x, layer.y);
      return { ...layer, x: point.x, y: point.y };
    }
    case "watermark":
      return layer;
  }
}

/** Badges stay 1…n in the order they were drawn, including after one is removed. */
export function renumberBadges(layers: Layer[]): Layer[] {
  let next = 1;
  let changed = false;
  const updated = layers.map((layer) => {
    if (layer.type !== "number") return layer;
    const value = next;
    next += 1;
    if (layer.n === value) return layer;
    changed = true;
    return { ...layer, n: value };
  });
  return changed ? updated : layers;
}

export function duplicateLayer(layer: Layer, offset = 16): Layer {
  const moved = moveLayer(layer, offset, offset);
  return { ...moved, id: uid() };
}

export function snapAngle45(x1: number, y1: number, x2: number, y2: number): Point {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const length = Math.hypot(dx, dy);
  if (length < 1) return { x: x2, y: y2 };
  const angle = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
  return {
    x: x1 + Math.cos(angle) * length,
    y: y1 + Math.sin(angle) * length,
  };
}

export function cycleSelectedLayer(layers: Layer[], currentId: string | null, reverse: boolean): string | null {
  const selectable = layers.filter((layer) => layer.type !== "watermark");
  if (selectable.length === 0) return null;
  if (!currentId) {
    return reverse ? selectable[selectable.length - 1]!.id : selectable[0]!.id;
  }
  const index = selectable.findIndex((layer) => layer.id === currentId);
  if (index < 0) return selectable[0]!.id;
  const step = reverse ? -1 : 1;
  const nextIndex = (index + step + selectable.length) % selectable.length;
  return selectable[nextIndex]!.id;
}

export function parseLayers(documentText: string): Layer[] {
  try {
    const value = JSON.parse(documentText) as Layer[];
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}
