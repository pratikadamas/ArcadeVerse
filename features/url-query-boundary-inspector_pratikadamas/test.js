"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const mod = require("./feature.js");

test("boundary inputs remain distinguishable from out-of-range fallback values", () => {
  const boundaryRes = mod.evaluateQueryParam("?limit=1", "limit", 1, 100, "clamp");
  assert.equal(boundaryRes.status, "boundary");
  assert.equal(boundaryRes.isBoundary, true);
  assert.equal(boundaryRes.clamped, false);

  const clampedRes = mod.evaluateQueryParam("?limit=0", "limit", 1, 100, "clamp");
  assert.equal(clampedRes.status, "clamped");
  assert.equal(clampedRes.isBoundary, false);
  assert.equal(clampedRes.clamped, true);
  assert.equal(clampedRes.effectiveValue, 1);
});

test("out-of-range query value is rejected in reject mode", () => {
  const res = mod.evaluateQueryParam("?limit=150", "limit", 1, 100, "reject");
  assert.equal(res.status, "rejected");
  assert.equal(res.effectiveValue, null);
});
