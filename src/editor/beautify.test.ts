import assert from "node:assert/strict";
import test from "node:test";
import { beautifyMetrics, DEFAULT_BEAUTIFY, parseBeautifyConfig } from "./beautify.ts";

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
});
