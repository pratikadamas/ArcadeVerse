"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const mod = require("./feature.js");

test("rounding ties follow half-away-from-zero consistently across positive and negative values", () => {
  const posTie = mod.snapToGrid(10.5, 7);
  const negTie = mod.snapToGrid(-10.5, 7);

  assert.equal(posTie.snapped, 14);
  assert.equal(negTie.snapped, -14);
  assert.equal(posTie.rule, "half-away-from-zero");
});
