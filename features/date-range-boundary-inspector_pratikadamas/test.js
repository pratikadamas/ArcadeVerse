"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const mod = require("./feature.js");

test("exact min and max boundary inputs are distinguishable from clamped fallback values", () => {
  const minRes = mod.evaluateBoundary("2026-01-01", "2026-01-01", "2026-12-31", "clamp");
  assert.equal(minRes.status, "boundary");
  assert.equal(minRes.isBoundary, true);
  assert.equal(minRes.clamped, false);

  const clampedRes = mod.evaluateBoundary("2025-12-31", "2026-01-01", "2026-12-31", "clamp");
  assert.equal(clampedRes.status, "clamped");
  assert.equal(clampedRes.isBoundary, false);
  assert.equal(clampedRes.clamped, true);
  assert.equal(clampedRes.effectiveValue, "2026-01-01");
});

test("out-of-range input is rejected in reject mode", () => {
  const res = mod.evaluateBoundary("2027-01-01", "2026-01-01", "2026-12-31", "reject");
  assert.equal(res.status, "rejected");
  assert.equal(res.effectiveValue, null);
});

test("malformed or invalid calendar dates are rejected", () => {
  const res = mod.evaluateBoundary("2026-02-30", "2026-01-01", "2026-12-31", "clamp");
  assert.equal(res.status, "rejected");
});
