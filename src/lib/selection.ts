export type Rect = { x: number; y: number; w: number; h: number };

export function normalize(x0: number, y0: number, x1: number, y1: number): Rect {
  const x = Math.min(x0, x1);
  const y = Math.min(y0, y1);
  return { x, y, w: Math.abs(x1 - x0), h: Math.abs(y1 - y0) };
}

export function square(x0: number, y0: number, x1: number, y1: number): Rect {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const side = Math.max(Math.abs(dx), Math.abs(dy));
  const sx = Math.sign(dx) || 1;
  const sy = Math.sign(dy) || 1;
  return normalize(x0, y0, x0 + sx * side, y0 + sy * side);
}

export function clampRect(rect: Rect, bounds: Rect): Rect {
  let { x, y, w, h } = rect;
  w = Math.min(w, bounds.w);
  h = Math.min(h, bounds.h);
  x = Math.min(Math.max(x, bounds.x), bounds.x + bounds.w - w);
  y = Math.min(Math.max(y, bounds.y), bounds.y + bounds.h - h);
  return { x, y, w, h };
}

/** Snap a rectangle to integer pixel boundaries so canvas crops stay 1:1 without subpixel resampling. */
export function snapRect(rect: Rect, bounds?: Rect): Rect {
  const x0 = Math.round(rect.x);
  const y0 = Math.round(rect.y);
  const w0 = Math.max(0, Math.round(rect.w));
  const h0 = Math.max(0, Math.round(rect.h));
  if (!bounds) return { x: x0, y: y0, w: w0, h: h0 };
  const bx = Math.round(bounds.x);
  const by = Math.round(bounds.y);
  const bw = Math.max(0, Math.round(bounds.w));
  const bh = Math.max(0, Math.round(bounds.h));
  const w = rect.w > 0 && bw > 0 ? Math.max(1, Math.min(w0 || 1, bw)) : Math.min(w0, bw);
  const h = rect.h > 0 && bh > 0 ? Math.max(1, Math.min(h0 || 1, bh)) : Math.min(h0, bh);
  const x = Math.min(Math.max(x0, bx), bx + bw - w);
  const y = Math.min(Math.max(y0, by), by + bh - h);
  return { x, y, w, h };
}

export function contains(rect: Rect, x: number, y: number, pad = 0): boolean {
  return x >= rect.x - pad && y >= rect.y - pad && x <= rect.x + rect.w + pad && y <= rect.y + rect.h + pad;
}

// WebView2 emits a pointermove at (0, 0), or far outside the webview, on mouseup.
export function isDragGlitch(point: { x: number; y: number }, last: { x: number; y: number }, bounds: { w: number; h: number }): boolean {
  const jumpedToOrigin = point.x <= 1 && point.y <= 1 && (last.x > 32 || last.y > 32);
  const outside = point.x < -2 || point.y < -2 || point.x > bounds.w + 2 || point.y > bounds.h + 2;
  return jumpedToOrigin || outside;
}

export function intersects(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function fromCenter(cx: number, cy: number, x: number, y: number, lockSquare: boolean): Rect {
  let hw = Math.abs(x - cx);
  let hh = Math.abs(y - cy);
  if (lockSquare) {
    const side = Math.max(hw, hh);
    hw = side;
    hh = side;
  }
  return { x: cx - hw, y: cy - hh, w: hw * 2, h: hh * 2 };
}

export function panRect(
  rect: Rect,
  dx: number,
  dy: number,
  bounds: Rect,
): { rect: Rect; actualDx: number; actualDy: number } {
  const shifted = clampRect({ ...rect, x: rect.x + dx, y: rect.y + dy }, bounds);
  return {
    rect: shifted,
    actualDx: shifted.x - rect.x,
    actualDy: shifted.y - rect.y,
  };
}

export function nudgeRectSize(
  rect: Rect,
  dw: number,
  dh: number,
  bounds: Rect,
  minSize = 4,
): Rect {
  const maxW = Math.max(minSize, bounds.x + bounds.w - rect.x);
  const maxH = Math.max(minSize, bounds.y + bounds.h - rect.y);
  return {
    x: rect.x,
    y: rect.y,
    w: Math.min(maxW, Math.max(minSize, rect.w + dw)),
    h: Math.min(maxH, Math.max(minSize, rect.h + dh)),
  };
}

export function hexToRgbString(hex: string): string {
  const match = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) return "rgb(0, 0, 0)";
  const value = match[1]!;
  const r = Number.parseInt(value.slice(0, 2), 16);
  const g = Number.parseInt(value.slice(2, 4), 16);
  const b = Number.parseInt(value.slice(4, 6), 16);
  return `rgb(${r}, ${g}, ${b})`;
}
