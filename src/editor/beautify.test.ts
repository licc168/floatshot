import assert from "node:assert/strict";
import test from "node:test";
import { beautifyMetrics, DEFAULT_BEAUTIFY, parseBeautifyConfig, renderBeautifyCanvas } from "./beautify.ts";

test("parseBeautifyConfig falls back cleanly on invalid input", () => {
  assert.equal(DEFAULT_BEAUTIFY.padding, 16);
  assert.deepEqual(parseBeautifyConfig(""), DEFAULT_BEAUTIFY);
  assert.deepEqual(parseBeautifyConfig("not-json"), DEFAULT_BEAUTIFY);
  const custom = parseBeautifyConfig(JSON.stringify({ enabled: true, background: "auroraMist", padding: 16, cornerRadius: 20, showHeader: false }));
  assert.equal(custom.enabled, true);
  assert.equal(custom.background, "auroraMist");
  assert.equal(custom.padding, 16);
  assert.equal(custom.cornerRadius, 20);
  assert.equal(custom.showHeader, false);
});

test("beautifyMetrics computes card, header, and outer frame dimensions", () => {
  const off = beautifyMetrics(400, 300, { ...DEFAULT_BEAUTIFY, enabled: false });
  assert.equal(off.totalW, 400);
  assert.equal(off.totalH, 300);
  assert.equal(off.headerH, 0);

  const on = beautifyMetrics(400, 300, { ...DEFAULT_BEAUTIFY, enabled: true, padding: 32, showHeader: true });
  assert.equal(on.headerH, 28);
  assert.equal(on.contentX, 32);
  assert.equal(on.contentY, 60);
  assert.equal(on.totalW, 464);
  assert.equal(on.totalH, 392);

  const scaled = beautifyMetrics(400, 300, { ...DEFAULT_BEAUTIFY, enabled: true, padding: 15, showHeader: true }, 1.5);
  assert.equal(Number.isInteger(scaled.contentX), true);
  assert.equal(Number.isInteger(scaled.contentY), true);
});

test("renderBeautifyCanvas blits content at integer coordinates without smoothing", () => {
  const draws: Array<{ x: number; y: number; smoothing: boolean }> = [];
  const ctx = {
    canvas: { width: 0, height: 0 },
    imageSmoothingEnabled: true,
    clearRect() {},
    save() {},
    restore() {},
    beginPath() {},
    rect() {},
    moveTo() {},
    lineTo() {},
    arcTo() {},
    closePath() {},
    clip() {},
    fillRect() {},
    arc() {},
    fill() {},
    stroke() {},
    createLinearGradient() { return { addColorStop() {} }; },
    drawImage(_img: unknown, x: number, y: number) {
      draws.push({ x, y, smoothing: this.imageSmoothingEnabled });
    },
  } as unknown as CanvasRenderingContext2D;
  const content = { width: 721, height: 393 } as unknown as HTMLCanvasElement;
  renderBeautifyCanvas(ctx, content, { ...DEFAULT_BEAUTIFY, enabled: true, padding: 0, showHeader: false, cornerRadius: 9, shadow: false }, 1);
  assert.deepEqual(draws, [{ x: 0, y: 0, smoothing: false }]);
});
