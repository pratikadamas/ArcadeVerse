"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const mod = require("./feature.js");

test("rounding ties follow half-away-from-zero consistently across positive and negative values", () => {
  const posTie = mod.snapToGrid(15, 10);
  const negTie = mod.snapToGrid(-15, 10);

  assert.equal(posTie.snapped, 20);
  assert.equal(negTie.snapped, -20);
  assert.equal(posTie.rule, "half-away-from-zero");
});
