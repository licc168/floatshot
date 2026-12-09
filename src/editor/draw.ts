import { renderBeautifyCanvas, type BeautifyConfig } from "./beautify.ts";
import type { Layer, Point } from "./model.ts";
import { snapRect, type Rect } from "../lib/selection.ts";

let sampleScratch: HTMLCanvasElement | null = null;
let blitScratch: HTMLCanvasElement | null = null;
let blurScratch: HTMLCanvasElement | null = null;

function getScratch(slot: "sample" | "blit" | "blur", width: number, height: number): HTMLCanvasElement {
  let canvas = slot === "sample" ? sampleScratch : slot === "blit" ? blitScratch : blurScratch;
  if (!canvas) {
    canvas = document.createElement("canvas");
    if (slot === "sample") sampleScratch = canvas;
    else if (slot === "blit") blitScratch = canvas;
    else blurScratch = canvas;
  }
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  return canvas;
}

function sourceBounds(image: CanvasImageSource): Rect | undefined {
  if ("naturalWidth" in image && "naturalHeight" in image && image.naturalWidth > 0 && image.naturalHeight > 0) {
    return { x: 0, y: 0, w: image.naturalWidth, h: image.naturalHeight };
  }
  if (
    "width" in image
    && "height" in image
    && typeof image.width === "number"
    && typeof image.height === "number"
    && image.width > 0
    && image.height > 0
  ) {
    return { x: 0, y: 0, w: image.width, h: image.height };
  }
  return undefined;
}

export function renderScene(
  ctx: CanvasRenderingContext2D,
  image: CanvasImageSource,
  rawSelection: Rect,
  layers: Layer[],
  viewScale: number,
  paintBase = true,
) {
  const selection = snapRect(rawSelection, sourceBounds(image));
  const width = Math.max(1, Math.round(selection.w * viewScale));
  const height = Math.max(1, Math.round(selection.h * viewScale));
  ctx.canvas.width = width;
  ctx.canvas.height = height;
  ctx.setTransform(viewScale, 0, 0, viewScale, 0, 0);
  ctx.clearRect(0, 0, selection.w, selection.h);
  // The live preview leaves the photo on the <img> under this canvas.
  // Drawing it again resamples the selection and looks softer than that photo.
  if (paintBase) paintPhoto(ctx, image, selection, width, height);

  const mosaics = layers.filter((layer): layer is Extract<Layer, { type: "mosaic" }> => layer.type === "mosaic");
  const pixelMosaics = mosaics.filter((layer) => (layer.mode ?? "pixelate") === "pixelate");
  if (pixelMosaics.length > 0) {
    const snapshot = paintBase
      ? (paintMarks(ctx, [], selection, viewScale), ctx.getImageData(0, 0, width, height))
      : sampleBasePhoto(image, selection, viewScale, width, height);
    if (!paintBase) {
      const pixels = snapshot.data;
      for (let index = 3; index < pixels.length; index += 4) pixels[index] = 0;
    }
    for (const layer of pixelMosaics) pixelate(snapshot, layer, selection, viewScale, !paintBase);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (paintBase) ctx.putImageData(snapshot, 0, 0);
    else blitMasked(ctx, snapshot);
    ctx.setTransform(viewScale, 0, 0, viewScale, 0, 0);
  }

  for (const layer of mosaics) {
    const mode = layer.mode ?? "pixelate";
    if (mode === "blur") drawBlurMosaic(ctx, image, layer, selection, viewScale);
    else if (mode === "solid") drawSolidMosaic(ctx, layer, selection);
  }

  const spotlights = layers.filter((layer): layer is Extract<Layer, { type: "spotlight" }> => layer.type === "spotlight");
  if (spotlights.length > 0) drawSpotlights(ctx, spotlights, selection);

  paintMarks(ctx, layers, selection, viewScale);
}

/** Fill and text are rasterized at device pixels. A fractional canvas scale would blur the glyphs. */
function paintDeviceRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  selection: Rect,
  viewScale: number,
) {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = color;
  ctx.fillRect(
    Math.round((x - selection.x) * viewScale),
    Math.round((y - selection.y) * viewScale),
    Math.max(1, Math.round(w * viewScale)),
    Math.max(1, Math.round(h * viewScale)),
  );
  ctx.restore();
}

function paintDeviceText(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
  color: string,
  size: number,
  selection: Rect,
  viewScale: number,
) {
  const scale = viewScale > 0 ? viewScale : 1;
  const px = Math.max(1, Math.round(size * scale));
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = color;
  ctx.font = `${px}px "Microsoft YaHei", "PingFang SC", "Segoe UI", sans-serif`;
  ctx.textBaseline = "top";
  text.split("\n").forEach((line, index) => {
    ctx.fillText(
      line,
      Math.round((x - selection.x) * scale),
      Math.round((y - selection.y) * scale + index * px * 1.25),
    );
  });
  ctx.restore();
}

function paintPhoto(
  ctx: CanvasRenderingContext2D,
  image: CanvasImageSource,
  selection: Rect,
  destW: number,
  destH: number,
) {
  const exact = destW === selection.w && destH === selection.h;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = !exact;
  if (!exact) ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, selection.x, selection.y, selection.w, selection.h, 0, 0, destW, destH);
  ctx.restore();
}

function paintMarks(ctx: CanvasRenderingContext2D, layers: Layer[], selection: Rect, viewScale: number) {
  ctx.save();
  ctx.translate(-selection.x, -selection.y);
  for (const layer of layers) {
    if (layer.type === "highlight") drawLayer(ctx, layer, selection, viewScale);
  }
  for (const layer of layers) {
    if (layer.type !== "mosaic" && layer.type !== "spotlight" && layer.type !== "highlight") {
      drawLayer(ctx, layer, selection, viewScale);
    }
  }
  ctx.restore();
}

function sampleBasePhoto(
  image: CanvasImageSource,
  selection: Rect,
  viewScale: number,
  width: number,
  height: number,
): ImageData {
  const canvas = getScratch("sample", width, height);
  const sample = canvas.getContext("2d", { willReadFrequently: true });
  if (!sample) return new ImageData(width, height);
  sample.setTransform(viewScale, 0, 0, viewScale, 0, 0);
  sample.clearRect(0, 0, selection.w, selection.h);
  paintPhoto(sample, image, selection, width, height);
  return sample.getImageData(0, 0, width, height);
}

function blitMasked(ctx: CanvasRenderingContext2D, snapshot: ImageData) {
  const canvas = getScratch("blit", snapshot.width, snapshot.height);
  const sample = canvas.getContext("2d");
  if (!sample) return;
  sample.putImageData(snapshot, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(canvas, 0, 0);
}

function drawSpotlights(ctx: CanvasRenderingContext2D, spotlights: Array<Extract<Layer, { type: "spotlight" }>>, selection: Rect) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, selection.w, selection.h);
  for (const item of spotlights) {
    const x = item.x - selection.x;
    const y = item.y - selection.y;
    const r = Math.min(6, Math.min(item.w, item.h) * 0.2);
    if (r > 0.5) {
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + item.w, y, x + item.w, y + item.h, r);
      ctx.arcTo(x + item.w, y + item.h, x, y + item.h, r);
      ctx.arcTo(x, y + item.h, x, y, r);
      ctx.arcTo(x, y, x + item.w, y, r);
      ctx.closePath();
    } else {
      ctx.rect(x, y, item.w, item.h);
    }
  }
  ctx.fillStyle = "rgba(0, 0, 0, 0.52)";
  ctx.fill("evenodd");
  ctx.strokeStyle = "rgba(255, 255, 255, 0.72)";
  ctx.lineWidth = 1.25;
  for (const item of spotlights) {
    ctx.strokeRect(item.x - selection.x, item.y - selection.y, item.w, item.h);
  }
  ctx.restore();
}

function drawSolidMosaic(ctx: CanvasRenderingContext2D, layer: Extract<Layer, { type: "mosaic" }>, selection: Rect) {
  ctx.save();
  ctx.translate(-selection.x, -selection.y);
  ctx.fillStyle = layer.color || "#111827";
  ctx.strokeStyle = layer.color || "#111827";
  if (layer.shape === "rect" && layer.x != null && layer.y != null && layer.w != null && layer.h != null) {
    const r = Math.min(4, Math.min(layer.w, layer.h) * 0.16);
    ctx.beginPath();
    if (r > 0.5) {
      ctx.roundRect(layer.x, layer.y, layer.w, layer.h, r);
    } else {
      ctx.rect(layer.x, layer.y, layer.w, layer.h);
    }
    ctx.fill();
  } else {
    strokePoints(ctx, layer.points, layer.color || "#111827", Math.max(8, layer.radius * 2));
  }
  ctx.restore();
}

function drawBlurMosaic(
  ctx: CanvasRenderingContext2D,
  image: CanvasImageSource,
  layer: Extract<Layer, { type: "mosaic" }>,
  selection: Rect,
  viewScale: number,
) {
  const width = Math.max(1, Math.round(selection.w * viewScale));
  const height = Math.max(1, Math.round(selection.h * viewScale));
  const blurCanvas = getScratch("blur", width, height);
  const bctx = blurCanvas.getContext("2d");
  if (!bctx) return;
  const blurPx = Math.max(3, Math.round((layer.block || 12) * 0.65 * viewScale));
  bctx.save();
  bctx.setTransform(viewScale, 0, 0, viewScale, 0, 0);
  bctx.clearRect(0, 0, selection.w, selection.h);
  bctx.filter = `blur(${blurPx}px)`;
  paintPhoto(bctx, image, selection, width, height);
  bctx.restore();

  ctx.save();
  if (layer.shape === "rect" && layer.x != null && layer.y != null && layer.w != null && layer.h != null) {
    ctx.beginPath();
    ctx.rect(layer.x - selection.x, layer.y - selection.y, layer.w, layer.h);
    ctx.clip();
    ctx.drawImage(blurCanvas, 0, 0, selection.w, selection.h);
  } else if (layer.points.length > 0) {
    const maskCanvas = getScratch("sample", width, height);
    const mctx = maskCanvas.getContext("2d");
    if (mctx) {
      mctx.save();
      mctx.setTransform(viewScale, 0, 0, viewScale, 0, 0);
      mctx.clearRect(0, 0, selection.w, selection.h);
      mctx.translate(-selection.x, -selection.y);
      mctx.lineCap = "round";
      mctx.lineJoin = "round";
      strokePoints(mctx, layer.points, "#000000", Math.max(8, layer.radius * 2));
      mctx.globalCompositeOperation = "source-in";
      mctx.setTransform(1, 0, 0, 1, 0, 0);
      mctx.drawImage(blurCanvas, 0, 0);
      mctx.restore();
      ctx.drawImage(maskCanvas, 0, 0, selection.w, selection.h);
    }
  }
  ctx.restore();
}

function drawLayer(ctx: CanvasRenderingContext2D, layer: Exclude<Layer, { type: "mosaic" } | { type: "spotlight" }>, selection: Rect, viewScale: number) {
  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  switch (layer.type) {
    case "rect":
    case "ellipse":
      if (layer.type === "rect" && layer.filled && !layer.translucent) {
        paintDeviceRect(ctx, layer.x, layer.y, layer.w, layer.h, layer.color, selection, viewScale);
        break;
      }
      traceShape(ctx, layer);
      ctx.strokeStyle = layer.color;
      ctx.lineWidth = layer.thickness;
      if (layer.filled && layer.translucent) {
        ctx.fillStyle = colorWithAlpha(layer.color, 0.22);
        ctx.fill();
        ctx.stroke();
      } else if (layer.filled) {
        ctx.fillStyle = layer.color;
        ctx.fill();
      } else {
        ctx.shadowColor = "rgba(0, 0, 0, 0.22)";
        ctx.shadowBlur = 2.5;
        ctx.shadowOffsetY = 1;
        ctx.stroke();
      }
      break;
    case "arrow":
      drawArrow(ctx, layer.x1, layer.y1, layer.x2, layer.y2, layer.color, layer.thickness);
      break;
    case "brush":
      strokePoints(ctx, layer.points, layer.color, layer.thickness);
      break;
    case "highlight":
      traceShape(ctx, { ...layer, type: layer.ellipse ? "ellipse" : "rect" });
      ctx.fillStyle = highlightFill(layer.color);
      ctx.fill();
      break;
    case "text":
      paintStyledText(ctx, layer, selection, viewScale);
      break;
    case "number":
      ctx.save();
      ctx.shadowColor = "rgba(0, 0, 0, 0.28)";
      ctx.shadowBlur = 3;
      ctx.shadowOffsetY = 1;
      ctx.beginPath();
      ctx.fillStyle = layer.color;
      ctx.arc(layer.x, layer.y, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = inkOn(layer.color);
      ctx.font = "bold 14px Segoe UI";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(layer.n), layer.x, layer.y + 1);
      break;
    case "watermark":
      ctx.globalAlpha = 0.18;
      ctx.fillStyle = layer.color;
      ctx.font = `${layer.size}px Segoe UI`;
      ctx.translate(selection.x, selection.y);
      for (let y = 24; y < selection.h; y += layer.size * 3) {
        for (let x = 12; x < selection.w; x += layer.size * Math.max(4, layer.text.length)) {
          ctx.fillText(layer.text, x, y);
        }
      }
      break;
  }
  ctx.restore();
}

function paintStyledText(
  ctx: CanvasRenderingContext2D,
  layer: Extract<Layer, { type: "text" }>,
  selection: Rect,
  viewScale: number,
) {
  const style = layer.bg ?? "none";
  if (style === "none") {
    if (layer.shadow === false) {
      paintDeviceText(ctx, layer.x, layer.y, layer.text, layer.color, layer.size, selection, viewScale);
      return;
    }
    ctx.save();
    ctx.shadowColor = "rgba(0, 0, 0, 0.42)";
    ctx.shadowBlur = 4;
    ctx.shadowOffsetY = 1;
    paintDeviceText(ctx, layer.x, layer.y, layer.text, layer.color, layer.size, selection, viewScale);
    ctx.restore();
    return;
  }
  const scale = viewScale > 0 ? viewScale : 1;
  const px = Math.max(1, Math.round(layer.size * scale));
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.font = `${px}px "Microsoft YaHei", "PingFang SC", "Segoe UI", sans-serif`;
  const lines = layer.text.split("\n");
  const maxWidth = lines.reduce((acc, line) => Math.max(acc, ctx.measureText(line).width), 0);
  const textHeight = Math.max(px, (Math.max(lines.length, 1) - 1) * px * 1.25 + px);
  const padX = Math.round(8 * scale);
  const padY = Math.round(5 * scale);
  const bx = Math.round((layer.x - selection.x) * scale) - padX;
  const by = Math.round((layer.y - selection.y) * scale) - padY;
  const bw = Math.max(px, Math.round(maxWidth)) + padX * 2;
  const bh = Math.round(textHeight) + padY * 2;
  const radius = Math.min(9 * scale, bh * 0.32);

  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.25)";
  ctx.shadowBlur = 6 * scale;
  ctx.shadowOffsetY = 2 * scale;
  ctx.beginPath();
  ctx.roundRect(bx, by, bw, bh, radius);
  if (style === "solid") {
    ctx.fillStyle = layer.color;
    ctx.fill();
    ctx.restore();
    paintDeviceText(ctx, layer.x, layer.y, layer.text, inkOn(layer.color), layer.size, selection, viewScale);
  } else {
    const darkInk = isDarkHex(layer.color);
    ctx.fillStyle = darkInk ? "rgba(247, 247, 249, 0.9)" : "rgba(22, 22, 26, 0.8)";
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = darkInk ? "rgba(0, 0, 0, 0.14)" : "rgba(255, 255, 255, 0.2)";
    ctx.lineWidth = Math.max(1, scale);
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, radius);
    ctx.stroke();
    paintDeviceText(ctx, layer.x, layer.y, layer.text, layer.color, layer.size, selection, viewScale);
  }
  ctx.restore();
}

export function isDarkHex(color: string | undefined): boolean {
  const hex = /^#([0-9a-f]{6})$/i.exec(color ?? "");
  const value = hex?.[1] ?? "";
  if (value.length !== 6) return false;
  const r = Number.parseInt(value.slice(0, 2), 16);
  const g = Number.parseInt(value.slice(2, 4), 16);
  const b = Number.parseInt(value.slice(4, 6), 16);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) < 75;
}

export function colorWithAlpha(color: string | undefined, alpha: number): string {
  const hex = /^#([0-9a-f]{6})$/i.exec(color ?? "");
  const value = hex?.[1] ?? "ef4444";
  const r = Number.parseInt(value.slice(0, 2), 16);
  const g = Number.parseInt(value.slice(2, 4), 16);
  const b = Number.parseInt(value.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** CSS size that puts one captured pixel on one device pixel. */
export function screenCssSize(pixelW: number, pixelH: number, dpr: number): { width: number; height: number } {
  const ratio = Number.isFinite(dpr) && dpr > 0 ? dpr : 1;
  return { width: pixelW / ratio, height: pixelH / ratio };
}

/** Canvas pixels per captured pixel. Stay at 1 when the screen can show the photo; never enlarge it. */
export function previewScale(selectionW: number, selectionH: number, cssW: number, cssH: number, dpr: number): number {
  if (!(selectionW > 0) || !(selectionH > 0)) return 1;
  const ratio = Number.isFinite(dpr) && dpr > 0 ? dpr : 1;
  if (!(cssW > 0) || !(cssH > 0)) return 1;
  const targetW = cssW * ratio;
  const targetH = cssH * ratio;
  if (Math.round(targetW) >= Math.round(selectionW) && Math.round(targetH) >= Math.round(selectionH)) {
    return 1;
  }
  const fit = Math.min(targetW / selectionW, targetH / selectionH);
  if (!Number.isFinite(fit) || fit <= 0) return 1;
  return Math.min(1, fit);
}

/** Dark ink on a light badge, light ink on a dark one. */
export function inkOn(color: string | undefined): string {
  const hex = /^#([0-9a-f]{6})$/i.exec(color ?? "");
  const value = hex?.[1] ?? "";
  if (value.length !== 6) return "#ffffff";
  const red = Number.parseInt(value.slice(0, 2), 16);
  const green = Number.parseInt(value.slice(2, 4), 16);
  const blue = Number.parseInt(value.slice(4, 6), 16);
  const luma = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  return luma > 160 ? "#111111" : "#ffffff";
}

/** Mosaic cells stay on the screenshot grid, so dragging a stroke does not slide the tiles. */
export function mosaicGridStart(min: number, origin: number, block: number): number {
  if (!(block > 0)) return min;
  const offset = ((min - origin) % block + block) % block;
  return min - offset;
}

export function highlightFill(color: string | undefined): string {
  const hex = /^#([0-9a-f]{6})$/i.exec(color ?? "");
  const value = hex?.[1] ?? "facc15";
  const red = Number.parseInt(value.slice(0, 2), 16);
  const green = Number.parseInt(value.slice(2, 4), 16);
  const blue = Number.parseInt(value.slice(4, 6), 16);
  return `rgba(${red}, ${green}, ${blue}, 0.38)`;
}

function traceShape(ctx: CanvasRenderingContext2D, layer: { type: string; x: number; y: number; w: number; h: number }) {
  ctx.beginPath();
  if (layer.type === "ellipse") {
    ctx.ellipse(layer.x + layer.w / 2, layer.y + layer.h / 2, Math.abs(layer.w) / 2, Math.abs(layer.h) / 2, 0, 0, Math.PI * 2);
  } else {
    ctx.rect(layer.x, layer.y, layer.w, layer.h);
  }
}

function strokePoints(ctx: CanvasRenderingContext2D, points: Point[], color: string, thickness: number) {
  if (points.length === 0) return;
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = thickness;
  if (points.length === 1) {
    ctx.beginPath();
    ctx.arc(points[0].x, points[0].y, Math.max(0.5, thickness / 2), 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  if (points.length === 2) {
    ctx.lineTo(points[1].x, points[1].y);
    ctx.stroke();
    return;
  }
  ctx.lineTo((points[0].x + points[1].x) / 2, (points[0].y + points[1].y) / 2);
  for (let index = 1; index < points.length - 1; index += 1) {
    const next = points[index + 1];
    ctx.quadraticCurveTo(points[index].x, points[index].y, (points[index].x + next.x) / 2, (points[index].y + next.y) / 2);
  }
  const last = points[points.length - 1];
  ctx.lineTo(last.x, last.y);
  ctx.stroke();
}

function drawArrow(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, color: string, thickness: number) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const length = Math.hypot(dx, dy);
  if (length < 3) return;
  const ux = dx / length;
  const uy = dy / length;
  const px = -uy;
  const py = ux;
  const headLen = Math.min(length * 0.58, Math.max(14, thickness * 4.8));
  const headHalf = Math.max(6.5, thickness * 2.35);
  const neckHalf = Math.max(1.6, thickness * 0.72);
  const tailHalf = Math.max(0.9, thickness * 0.34);
  const neckDist = headLen * 0.8;
  const baseX = x2 - ux * headLen;
  const baseY = y2 - uy * headLen;
  const neckX = x2 - ux * neckDist;
  const neckY = y2 - uy * neckDist;
  ctx.save();
  ctx.fillStyle = color;
  ctx.shadowColor = "rgba(0, 0, 0, 0.26)";
  ctx.shadowBlur = 3;
  ctx.shadowOffsetY = 1.5;
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(baseX + px * headHalf, baseY + py * headHalf);
  ctx.lineTo(neckX + px * neckHalf, neckY + py * neckHalf);
  ctx.lineTo(x1 + px * tailHalf, y1 + py * tailHalf);
  ctx.quadraticCurveTo(x1 - ux * tailHalf * 1.4, y1 - uy * tailHalf * 1.4, x1 - px * tailHalf, y1 - py * tailHalf);
  ctx.lineTo(neckX - px * neckHalf, neckY - py * neckHalf);
  ctx.lineTo(baseX - px * headHalf, baseY - py * headHalf);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function pixelate(snapshot: ImageData, layer: Extract<Layer, { type: "mosaic" }>, selection: Rect, viewScale: number, isolate = false) {
  const block = Math.max(2, Math.round(layer.block * viewScale));
  const pixels = snapshot.data;
  const width = snapshot.width;
  const height = snapshot.height;
  const isRect = layer.shape === "rect" && layer.x != null && layer.y != null && layer.w != null && layer.h != null;
  if (!isRect && layer.points.length === 0) return;
  const minX = isRect
    ? Math.max(0, Math.floor((layer.x! - selection.x) * viewScale))
    : Math.max(0, Math.floor((Math.min(...layer.points.map((point) => point.x)) - layer.radius - selection.x) * viewScale));
  const minY = isRect
    ? Math.max(0, Math.floor((layer.y! - selection.y) * viewScale))
    : Math.max(0, Math.floor((Math.min(...layer.points.map((point) => point.y)) - layer.radius - selection.y) * viewScale));
  const maxX = isRect
    ? Math.min(width, Math.ceil((layer.x! + layer.w! - selection.x) * viewScale))
    : Math.min(width, Math.ceil((Math.max(...layer.points.map((point) => point.x)) + layer.radius - selection.x) * viewScale));
  const maxY = isRect
    ? Math.min(height, Math.ceil((layer.y! + layer.h! - selection.y) * viewScale))
    : Math.min(height, Math.ceil((Math.max(...layer.points.map((point) => point.y)) + layer.radius - selection.y) * viewScale));
  const originX = Math.round(-selection.x * viewScale);
  const originY = Math.round(-selection.y * viewScale);
  const startX = mosaicGridStart(minX, originX, block);
  const startY = mosaicGridStart(minY, originY, block);
  for (let y = startY; y < maxY; y += block) {
    for (let x = startX; x < maxX; x += block) {
      const x0 = Math.max(x, minX, 0);
      const y0 = Math.max(y, minY, 0);
      const x1 = Math.min(x + block, maxX, width);
      const y1 = Math.min(y + block, maxY, height);
      if (x0 >= x1 || y0 >= y1) continue;
      if (!isRect) {
        const imageX = selection.x + ((x0 + x1) / 2) / viewScale;
        const imageY = selection.y + ((y0 + y1) / 2) / viewScale;
        if (!nearStroke(imageX, imageY, layer.points, layer.radius)) continue;
      }
      const bw = x1 - x0;
      const bh = y1 - y0;
      let r = 0;
      let g = 0;
      let b = 0;
      let count = 0;
      for (let yy = 0; yy < bh; yy += 1) {
        for (let xx = 0; xx < bw; xx += 1) {
          const offset = ((y0 + yy) * width + (x0 + xx)) * 4;
          r += pixels[offset];
          g += pixels[offset + 1];
          b += pixels[offset + 2];
          count += 1;
        }
      }
      if (count === 0) continue;
      r = Math.round(r / count);
      g = Math.round(g / count);
      b = Math.round(b / count);
      for (let yy = 0; yy < bh; yy += 1) {
        for (let xx = 0; xx < bw; xx += 1) {
          const offset = ((y0 + yy) * width + (x0 + xx)) * 4;
          pixels[offset] = r;
          pixels[offset + 1] = g;
          pixels[offset + 2] = b;
          if (isolate) pixels[offset + 3] = 255;
        }
      }
    }
  }
}

function nearStroke(x: number, y: number, points: Point[], radius: number): boolean {
  const radiusSq = radius * radius;
  for (let index = 0; index < points.length; index += 1) {
    const start = points[index];
    const end = points[Math.min(points.length - 1, index + 1)];
    if (distanceToSegment(x, y, start, end) <= radiusSq) return true;
  }
  return false;
}

function distanceToSegment(x: number, y: number, start: Point, end: Point): number {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const length = dx * dx + dy * dy;
  const t = length === 0 ? 0 : Math.max(0, Math.min(1, ((x - start.x) * dx + (y - start.y) * dy) / length));
  const px = start.x + t * dx - x;
  const py = start.y + t * dy - y;
  return px * px + py * py;
}

/** Painted selection as RGBA. Scale 1 matches one captured pixel. */
export function renderRgba(
  image: CanvasImageSource,
  selection: Rect,
  layers: Layer[],
  beautify?: BeautifyConfig,
): { pixels: Uint8ClampedArray<ArrayBuffer>; width: number; height: number } {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("canvas");
  renderScene(ctx, image, selection, layers, 1);
  if (beautify?.enabled) {
    const out = document.createElement("canvas");
    const octx = out.getContext("2d", { willReadFrequently: true });
    if (!octx) throw new Error("canvas");
    renderBeautifyCanvas(octx, canvas, beautify, 1);
    const frame = octx.getImageData(0, 0, out.width, out.height);
    return { pixels: frame.data, width: out.width, height: out.height };
  }
  const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return { pixels: frame.data, width: canvas.width, height: canvas.height };
}

export type RenderedPng = { base64: string; bytes: Uint8Array<ArrayBuffer> };

export async function renderPng(
  image: CanvasImageSource,
  selection: Rect,
  layers: Layer[],
  annotate: boolean,
  beautify?: BeautifyConfig,
): Promise<RenderedPng> {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas");
  renderScene(ctx, image, selection, annotate ? layers : [], 1);
  let targetCanvas = canvas;
  if (beautify?.enabled) {
    const out = document.createElement("canvas");
    const octx = out.getContext("2d");
    if (!octx) throw new Error("canvas");
    renderBeautifyCanvas(octx, canvas, beautify, 1);
    targetCanvas = out;
  }
  const blob = await new Promise<Blob | null>((resolve) => targetCanvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("png");
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  const chunk = 0x4000;
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
  }
  return { base64: btoa(binary), bytes };
}
