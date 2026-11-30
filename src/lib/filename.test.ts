import assert from "node:assert/strict";
import test from "node:test";
import { formatFilename } from "./filename.ts";

test("formats template variables and appends .png once", () => {
  const now = new Date(2026, 10, 5, 9, 4, 7);
  assert.equal(
    formatFilename("Shotlet_{datetime}_{width}x{height}", { width: 800, height: 600, now }),
    "Shotlet_2026-11-05_09-04-07_800x600.png",
  );
  assert.equal(
    formatFilename("{date}_{time}.png", { width: 100, height: 50, now }),
    "2026-11-05_09-04-07.png",
  );
});

test("sanitizes invalid filename characters and falls back on empty template", () => {
  const now = new Date(2026, 0, 2, 3, 4, 5);
  assert.equal(
    formatFilename("shot:a/b*c?_{width}", { width: 320, height: 240, now }),
    "shot_a_b_c__320.png",
  );
  assert.equal(
    formatFilename("   ", { width: 640, height: 480, now }),
    "Shotlet_2026-01-02_03-04-05_640x480.png",
  );
});
