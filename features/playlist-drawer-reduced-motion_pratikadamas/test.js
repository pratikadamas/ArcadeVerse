"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const mod = require("./feature.js");

test("no animated state remains stuck mid-transition when reduced-motion is toggled on", () => {
  const guard = mod.createDrawerMotionGuard();
  const mid = guard.beginTransition(true);
  assert.equal(mid.animating, true);
  assert.equal(mid.progress, 0.5);

  const settled = guard.settleOnReducedMotion(true);
  assert.equal(settled.animating, false);
  assert.equal(settled.open, true);
  assert.equal(settled.progress, 1);
});

test("isReducedMotionActive respects explicit env override", () => {
  assert.equal(mod.isReducedMotionActive({ reducedMotion: true }), true);
  assert.equal(mod.isReducedMotionActive({ reducedMotion: false }), false);
});
