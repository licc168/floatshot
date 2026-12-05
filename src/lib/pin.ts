export const PIN_BASE_WIDTH = 420;
export const PIN_BASE_HEIGHT = 280;
export const PIN_MIN_SCALE = 0.2;
export const PIN_MAX_SCALE = 4;
export const PIN_SCALE_STEP = 0.025;
export const PIN_MIN_OPACITY = 0.15;
export const PIN_MAX_OPACITY = 1;
export const PIN_OPACITY_STEP = 0.05;
export const PIN_DOUBLE_CLICK_MS = 400;
export const PIN_DOUBLE_CLICK_DIST = 8;
/** Physical pixels of transparent margin around the cut. Must match PIN_GLOW in src-tauri/src/ui.rs. */
export const PIN_GLOW = 22;
/** CSS pixels reserved above a Live Pin for `.pin-live-bar` (30px bar + 6px gap). Must match LIVE_PIN_BAR_CSS_PX in src-tauri/src/ui.rs. */
export const LIVE_PIN_BAR_PX = 36;

export type Size = { w: number; h: number };
export type Point = { x: number; y: number };
export type ClickStamp = { time: number; x: number; y: number };

export function clampScale(value: number): number {
  return Math.min(PIN_MAX_SCALE, Math.max(PIN_MIN_SCALE, value));
}

/** One wheel tick changes size by a small ratio, same at every zoom. */
export function nextScale(value: number, zoomIn: boolean): number {
  const factor = zoomIn ? 1 + PIN_SCALE_STEP : 1 / (1 + PIN_SCALE_STEP);
  return clampScale(value * factor);
}

/** Contain-fit a natural image size into the pin window, like object-fit: contain. */
export function fittedSize(naturalW: number, naturalH: number, boxW = PIN_BASE_WIDTH, boxH = PIN_BASE_HEIGHT): Size {
  const width = Math.max(1, naturalW);
  const height = Math.max(1, naturalH);
  const scale = Math.min(boxW / width, boxH / height);
  return {
    w: Math.max(1, Math.round(width * scale)),
    h: Math.max(1, Math.round(height * scale)),
  };
}

/**
 * Window size for a cut-out pin. Scale 1 is one image pixel per screen pixel,
 * so the sticker keeps the selection's on-screen size instead of shrinking
 * into a fixed box.
 */
export function pinWindowSize(naturalW: number, naturalH: number, scale: number): Size {
  const zoom = clampScale(scale);
  return {
    w: Math.max(1, Math.round(Math.max(1, naturalW) * zoom)),
    h: Math.max(1, Math.round(Math.max(1, naturalH) * zoom)),
  };
}

/** Window around the cut: picture size plus a fixed glow margin on every side. */
export function pinFrameSize(imageW: number, imageH: number, glow = PIN_GLOW): Size {
  return {
    w: Math.max(1, Math.round(imageW)) + glow * 2,
    h: Math.max(1, Math.round(imageH)) + glow * 2,
  };
}

/** Top-left of the window so the picture itself stays on (x, y). */
export function pinFrameOrigin(x: number, y: number, glow = PIN_GLOW): Point {
  return { x: x - glow, y: y - glow };
}

/** CSS pixels that equal PIN_GLOW physical pixels at the current screen scale. */
export function pinGlowCssPx(devicePixelRatio = 1): number {
  const ratio = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0 ? devicePixelRatio : 1;
  return PIN_GLOW / ratio;
}

/** CSS pixels from the top of a Live Pin window to the top edge of its live canvas. */
export function livePinTopCssPx(devicePixelRatio = 1): number {
  return pinGlowCssPx(devicePixelRatio) + LIVE_PIN_BAR_PX;
}

/** New top-left so the window stays centered when its size changes. */
export function centeredOrigin(x: number, y: number, oldW: number, oldH: number, newW: number, newH: number): Point {
  return {
    x: x - (newW - oldW) / 2,
    y: y - (newH - oldH) / 2,
  };
}

export function isDoubleClick(prev: ClickStamp | null, next: ClickStamp, maxMs = PIN_DOUBLE_CLICK_MS, maxDist = PIN_DOUBLE_CLICK_DIST): boolean {
  if (!prev) return false;
  const dt = next.time - prev.time;
  if (dt < 0 || dt > maxMs) return false;
  const dx = next.x - prev.x;
  const dy = next.y - prev.y;
  return dx * dx + dy * dy <= maxDist * maxDist;
}

export type LiveWindowCandidate = {
  id?: number;
  title: string;
  x: number;
  y: number;
  width: number;
  height: number;
  z: number;
};

export type LiveWindowMatch = {
  window: LiveWindowCandidate & { id: number };
  crop: { x: number; y: number; w: number; h: number } | null;
};

function intersectArea(
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number },
): number {
  const x0 = Math.max(a.x, b.x);
  const y0 = Math.max(a.y, b.y);
  const x1 = Math.min(a.x + a.w, b.x + b.w);
  const y1 = Math.min(a.y + a.h, b.y + b.h);
  if (x1 <= x0 || y1 <= y0) return 0;
  return (x1 - x0) * (y1 - y0);
}

function isFullWindowMatch(
  region: { x: number; y: number; w: number; h: number },
  win: LiveWindowCandidate,
): boolean {
  return Math.abs(region.x - win.x) <= 3
    && Math.abs(region.y - win.y) <= 3
    && Math.abs(region.w - win.width) <= 3
    && Math.abs(region.h - win.height) <= 3;
}

function toWindowCrop(
  region: { x: number; y: number; w: number; h: number },
  win: LiveWindowCandidate,
): { x: number; y: number; w: number; h: number } | null {
  if (isFullWindowMatch(region, win)) return null;
  return {
    x: Math.round(region.x - win.x),
    y: Math.round(region.y - win.y),
    w: Math.max(1, Math.round(region.w)),
    h: Math.max(1, Math.round(region.h)),
  };
}

/**
 * Resolve whether a Live Pin selection belongs to a specific app window (so covering
 * that app does not leak another app's pixels) or should track the screen region.
 */
export function resolveLiveTargetWindow(
  region: { x: number; y: number; w: number; h: number },
  screenSize: Size,
  windows: LiveWindowCandidate[],
  clickedWin: LiveWindowCandidate | null,
): LiveWindowMatch | null {
  const regionArea = Math.max(1, region.w * region.h);

  if (clickedWin && (clickedWin.id ?? 0) > 0 && clickedWin.width > 0 && clickedWin.height > 0) {
    const overlap = intersectArea(region, {
      x: clickedWin.x,
      y: clickedWin.y,
      w: clickedWin.width,
      h: clickedWin.height,
    });
    if (overlap >= regionArea * 0.5) {
      return {
        window: clickedWin as LiveWindowCandidate & { id: number },
        crop: toWindowCrop(region, clickedWin),
      };
    }
  }

  if (
    region.x <= 2
    && region.y <= 2
    && region.w >= screenSize.w - 4
    && region.h >= screenSize.h - 4
  ) {
    return null;
  }

  const cx = region.x + region.w / 2;
  const cy = region.y + region.h / 2;
  const valid = windows
    .filter((win): win is LiveWindowCandidate & { id: number } =>
      (win.id ?? 0) > 0 && win.width > 0 && win.height > 0,
    )
    .sort((a, b) => a.z - b.z);

  const topWin = valid.find(
    (win) => cx >= win.x && cy >= win.y && cx <= win.x + win.width && cy <= win.y + win.height,
  );
  if (!topWin) return null;

  const overlap = intersectArea(region, {
    x: topWin.x,
    y: topWin.y,
    w: topWin.width,
    h: topWin.height,
  });
  if (overlap < regionArea * 0.8) return null;

  const occluded = valid.some(
    (other) =>
      other.id !== topWin.id
      && other.z < topWin.z
      && intersectArea(region, { x: other.x, y: other.y, w: other.width, h: other.height }) > regionArea * 0.2,
  );
  if (occluded) return null;

  return {
    window: topWin,
    crop: toWindowCrop(region, topWin),
  };
}
