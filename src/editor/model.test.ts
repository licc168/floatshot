import assert from "node:assert/strict";
import test from "node:test";
import { cycleSelectedLayer, duplicateLayer, hitTest, layerBounds, moveLayer, renumberBadges, resizeTextLayer, snapAngle45, type Layer } from "./model.ts";

function textLayer(text: string, size: number, x = 10, y = 30): Extract<Layer, { type: "text" }> {
  return { id: "a", type: "text", x, y, text, color: "#111", size };
}

test("text bounds follow the line height used when drawing", () => {
  const one = layerBounds(textLayer("Hi", 20));
  assert.equal(one.x, 10);
  assert.equal(one.y, 30);
  assert.equal(one.h, 20);
  assert.ok(one.w > 20);
  const two = layerBounds(textLayer("你好\n世界", 20, 0, 0));
  assert.equal(two.h, 45);
  assert.ok(two.w >= 40);
});

test("south-east drag scales the font from the top left", () => {
  const layer = textLayer("Hi", 20);
  const old = layerBounds(layer);
  const next = resizeTextLayer(layer, { ...old, h: old.h * 2, w: old.w * 2 }, "se");
  assert.equal(next.size, 40);
  assert.equal(next.x, 10);
  assert.equal(next.y, 30);
});

test("north-west drag keeps the bottom-right corner", () => {
  const layer = textLayer("Hi", 20);
  const old = layerBounds(layer);
  const next = resizeTextLayer(layer, { x: old.x, y: old.y - old.h, w: old.w, h: old.h * 2 }, "nw");
  assert.equal(next.size, 40);
  const box = layerBounds(next);
  assert.equal(box.x + box.w, old.x + old.w);
  assert.equal(box.y + box.h, old.y + old.h);
});

test("a click on the glyphs selects the text", () => {
  const layer = textLayer("你好", 28, 40, 50);
  const box = layerBounds(layer);
  assert.equal(hitTest([layer], box.x + 4, box.y + 4), "a");
  assert.equal(hitTest([layer], box.x - 40, box.y), null);
});

test("deleting a badge closes the gap in the sequence", () => {
  const badges: Layer[] = [
    { id: "a", type: "number", x: 0, y: 0, n: 1, color: "#111" },
    { id: "b", type: "number", x: 10, y: 0, n: 2, color: "#111" },
    { id: "c", type: "number", x: 20, y: 0, n: 3, color: "#111" },
  ];
  const next = renumberBadges(badges.filter((layer) => layer.id !== "b"));
  assert.deepEqual(next.map((layer) => layer.type === "number" ? layer.n : 0), [1, 2]);
});

test("duplicateLayer clones with new id and offset", () => {
  const src: Layer = { id: "r1", type: "rect", x: 10, y: 20, w: 40, h: 30, color: "#ef4444", thickness: 3, filled: false };
  const copy = duplicateLayer(src, 16);
  assert.notEqual(copy.id, src.id);
  assert.deepEqual(layerBounds(copy), { x: 26, y: 36, w: 40, h: 30 });
});

test("snapAngle45 snaps endpoints to nearest 45-degree angle", () => {
  const snapped = snapAngle45(0, 0, 100, 12);
  assert.ok(Math.abs(snapped.y) < 1e-6);
  assert.ok(snapped.x > 100);
  const diag = snapAngle45(10, 10, 110, 95);
  assert.ok(Math.abs((diag.x - 10) - (diag.y - 10)) < 1e-6);
});

test("cycleSelectedLayer skips watermarks and wraps both directions", () => {
  const layers: Layer[] = [
    { id: "w", type: "watermark", text: "Shotlet", color: "#111", size: 24 },
    { id: "a", type: "rect", x: 0, y: 0, w: 10, h: 10, color: "#ef4444", thickness: 2, filled: false },
    { id: "b", type: "spotlight", x: 20, y: 20, w: 30, h: 30 },
  ];
  assert.equal(cycleSelectedLayer(layers, null, false), "a");
  assert.equal(cycleSelectedLayer(layers, "a", false), "b");
  assert.equal(cycleSelectedLayer(layers, "b", false), "a");
  assert.equal(cycleSelectedLayer(layers, "a", true), "b");
});

test("spotlight and rect mosaic support bounds, move, and hitTest", () => {
  const spot: Layer = { id: "s1", type: "spotlight", x: 10, y: 15, w: 50, h: 40 };
  const movedSpot = moveLayer(spot, 5, -5);
  assert.deepEqual(layerBounds(movedSpot), { x: 15, y: 10, w: 50, h: 40 });
  assert.equal(hitTest([movedSpot], 20, 20), "s1");

  const rectMosaic: Layer = { id: "m1", type: "mosaic", shape: "rect", mode: "solid", points: [], radius: 18, block: 12, x: 40, y: 50, w: 60, h: 20, color: "#111827" };
  assert.deepEqual(layerBounds(rectMosaic), { x: 40, y: 50, w: 60, h: 20 });
  assert.equal(hitTest([rectMosaic], 70, 60), "m1");
  assert.equal(hitTest([rectMosaic], 10, 10), null);
});

test("arrow hitTest ignores empty bounding-box corners", () => {
  const arrow: Layer = { id: "a1", type: "arrow", x1: 0, y1: 0, x2: 100, y2: 100, color: "#ef4444", thickness: 4 };
  assert.equal(hitTest([arrow], 50, 50), "a1");
  assert.equal(hitTest([arrow], 5, 95), null);
});
