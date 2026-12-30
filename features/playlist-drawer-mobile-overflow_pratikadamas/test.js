"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const mod = require("./feature.js");

test("clamped drawer width never exceeds 320px or 390px mobile viewports", () => {
  const w320 = mod.clampDrawerWidth(320, 420);
  const w390 = mod.clampDrawerWidth(390, 420);

  assert.equal(w320, 320);
  assert.equal(w390, 390);
  assert.equal(mod.hasHorizontalOverflow(w320, 320), false);
  assert.equal(mod.hasHorizontalOverflow(w390, 390), false);
});

test("detects overflow when scrollWidth exceeds innerWidth", () => {
  assert.equal(mod.hasHorizontalOverflow(360, 320), true);
});
