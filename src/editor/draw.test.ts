import assert from "node:assert/strict";
import test from "node:test";
import { colorWithAlpha, highlightFill, inkOn, isDarkHex, mosaicGridStart, previewScale, renderScene, screenCssSize } from "./draw.ts";

test("highlight uses the chosen color at marker opacity", () => {
  assert.equal(highlightFill("#ef4444"), "rgba(239, 68, 68, 0.38)");
  assert.equal(highlightFill("#3b82f6"), "rgba(59, 130, 246, 0.38)");
});

test("a highlight saved before colors existed stays yellow", () => {
  assert.equal(highlightFill(undefined), "rgba(250, 204, 21, 0.38)");
});

test("a screen-sized selection stays at the captured resolution", () => {
  assert.equal(previewScale(1920, 1080, 1920, 1080, 1), 1);
  assert.equal(previewScale(2880, 1800, 1920, 1200, 1.5), 1);
});

test("preview matches the screen when the window is smaller than the photo", () => {
  assert.equal(previewScale(3840, 2160, 1920, 1080, 1), 0.5);
});

test("preview never enlarges past the captured photo", () => {
  assert.equal(previewScale(800, 600, 1600, 1200, 1), 1);
});

test("unknown layout keeps the photo at full resolution", () => {
  assert.equal(previewScale(2560, 1440, 0, 0, 1.5), 1);
});

test("a light badge uses dark digits", () => {
  assert.equal(inkOn("#f59e0b"), "#111111");
  assert.equal(inkOn("#ef4444"), "#ffffff");
});

test("mosaic tiles stay locked to the screenshot grid", () => {
  assert.equal(mosaicGridStart(23, 0, 10), 20);
  assert.equal(mosaicGridStart(3, -5, 10), -5);
  assert.equal(mosaicGridStart(8, 0, 10), 0);
});

test("the frozen frame is sized so one photo pixel is one device pixel", () => {
  assert.deepEqual(screenCssSize(2880, 1800, 1.5), { width: 1920, height: 1200 });
  assert.deepEqual(screenCssSize(1920, 1080, 1), { width: 1920, height: 1080 });
});

test("translucent fill and frosted text card luminance helpers", () => {
  assert.equal(colorWithAlpha("#ef4444", 0.22), "rgba(239, 68, 68, 0.22)");
  assert.equal(isDarkHex("#111827"), true);
  assert.equal(isDarkHex("#ffffff"), false);
});

test("previewScale absorbs subpixel layout rounding near 1:1", () => {
  assert.equal(previewScale(721, 393, 720.8, 392.8, 1), 1);
  assert.equal(previewScale(721, 393, 360.4, 196.4, 2), 1);
  assert.equal(previewScale(100, 100, 99, 100, 1), 0.99);
});

test("renderScene snaps fractional selections and blits 1:1 without smoothing", () => {
  const calls: Array<{ args: unknown[]; smoothing: boolean; quality: string; transform: number[] }> = [];
  let transform = [1, 0, 0, 1, 0, 0];
  const ctx = {
    canvas: { width: 0, height: 0 },
    imageSmoothingEnabled: true,
    imageSmoothingQuality: "low",
    save() {},
    restore() {},
    setTransform(...args: number[]) { transform = args; },
    clearRect() {},
    translate() {},
    drawImage(...args: unknown[]) {
      calls.push({
        args,
        smoothing: this.imageSmoothingEnabled,
        quality: this.imageSmoothingQuality,
        transform: [...transform],
      });
    },
  } as unknown as CanvasRenderingContext2D;
  const image = { naturalWidth: 1920, naturalHeight: 1080 } as unknown as CanvasImageSource;

  renderScene(ctx, image, { x: 540.48, y: 425.52, w: 720.63, h: 392.71 }, [], 1, true);
  assert.equal(ctx.canvas.width, 721);
  assert.equal(ctx.canvas.height, 393);
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0]!.args.slice(1), [540, 426, 721, 393, 0, 0, 721, 393]);
  assert.equal(calls[0]!.smoothing, false);
  assert.deepEqual(calls[0]!.transform, [1, 0, 0, 1, 0, 0]);

  calls.length = 0;
  renderScene(ctx, image, { x: 100.4, y: 200.6, w: 800.2, h: 400.4 }, [], 0.5, true);
  assert.equal(ctx.canvas.width, 400);
  assert.equal(ctx.canvas.height, 200);
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0]!.args.slice(1), [100, 201, 800, 400, 0, 0, 400, 200]);
  assert.equal(calls[0]!.smoothing, true);
  assert.equal(calls[0]!.quality, "high");
});
