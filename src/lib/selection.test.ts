import assert from "node:assert/strict";
import test from "node:test";
import { clampRect, fromCenter, hexToRgbString, isDragGlitch, normalize, nudgeRectSize, panRect, snapRect, square } from "./selection.ts";

test("normalize keeps a drag that moves up-left", () => {
  const rect = normalize(80, 60, 20, 10);
  assert.deepEqual(rect, { x: 20, y: 10, w: 60, h: 50 });
});

test("shift-square uses the longer side and the drag direction", () => {
  const rect = square(10, 10, 40, 20);
  assert.deepEqual(rect, { x: 10, y: 10, w: 30, h: 30 });
  const up = square(10, 10, 4, 20);
  assert.equal(up.x, 0);
  assert.equal(up.w, 10);
  assert.equal(up.h, 10);
});

test("mouseup glitch at the origin is ignored, a real drag to the corner is kept", () => {
  const bounds = { w: 1920, h: 1080 };
  assert.equal(isDragGlitch({ x: 0, y: 0 }, { x: 400, y: 300 }, bounds), true);
  assert.equal(isDragGlitch({ x: 0, y: 0 }, { x: 10, y: 12 }, bounds), false);
  assert.equal(isDragGlitch({ x: 1900, y: 1000 }, { x: 400, y: 300 }, bounds), false);
  assert.equal(isDragGlitch({ x: -40, y: 10 }, { x: 20, y: 20 }, bounds), true);
});

test("clamp keeps a selection inside the desktop", () => {
  const rect = clampRect({ x: -20, y: 10, w: 100, h: 40 }, { x: 0, y: 0, w: 200, h: 80 });
  assert.deepEqual(rect, { x: 0, y: 10, w: 100, h: 40 });
});

test("fromCenter expands symmetrically and honors lockSquare", () => {
  assert.deepEqual(fromCenter(100, 100, 130, 115, false), { x: 70, y: 85, w: 60, h: 30 });
  assert.deepEqual(fromCenter(100, 100, 130, 115, true), { x: 70, y: 70, w: 60, h: 60 });
});

test("panRect clamps inside bounds and reports actual delta", () => {
  const bounds = { x: 0, y: 0, w: 200, h: 100 };
  const moved = panRect({ x: 140, y: 10, w: 50, h: 30 }, 25, 10, bounds);
  assert.deepEqual(moved.rect, { x: 150, y: 20, w: 50, h: 30 });
  assert.equal(moved.actualDx, 10);
  assert.equal(moved.actualDy, 10);
});

test("nudgeRectSize adjusts dimensions within bounds and minSize", () => {
  const bounds = { x: 0, y: 0, w: 200, h: 100 };
  assert.deepEqual(nudgeRectSize({ x: 10, y: 10, w: 50, h: 40 }, 10, -50, bounds), { x: 10, y: 10, w: 60, h: 4 });
  assert.deepEqual(nudgeRectSize({ x: 180, y: 10, w: 10, h: 20 }, 50, 0, bounds), { x: 180, y: 10, w: 20, h: 20 });
});

test("hexToRgbString converts hex colors to rgb()", () => {
  assert.equal(hexToRgbString("#ff3b30"), "rgb(255, 59, 48)");
  assert.equal(hexToRgbString("#000000"), "rgb(0, 0, 0)");
});

test("snapRect aligns fractional coordinates to integer pixels inside bounds", () => {
  const bounds = { x: 0, y: 0, w: 1920, h: 1080 };
  assert.deepEqual(
    snapRect({ x: 540.48, y: 425.52, w: 720.63, h: 392.71 }, bounds),
    { x: 540, y: 426, w: 721, h: 393 },
  );
  assert.deepEqual(
    snapRect({ x: 1919.6, y: 1079.6, w: 0.4, h: 0.4 }, bounds),
    { x: 1919, y: 1079, w: 1, h: 1 },
  );
  assert.deepEqual(
    snapRect({ x: -2.4, y: -1.6, w: 100.3, h: 50.6 }, bounds),
    { x: 0, y: 0, w: 100, h: 51 },
  );
  assert.deepEqual(snapRect({ x: 10.4, y: 20.6, w: 0, h: 0 }, bounds), { x: 10, y: 21, w: 0, h: 0 });
});
