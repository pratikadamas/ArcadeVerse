"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const mod = require("./feature.js");

test("crossing a threshold announces state change politely without stealing focus", () => {
  const ctrl = mod.createGaugeController(30, 60, 85);
  const warnRes = ctrl.setValue(65);
  assert.equal(warnRes.level, "warning");
  assert.equal(warnRes.crossed, true);
  assert.equal(warnRes.announcement, "Threshold crossed: WARNING (65%)");

  const critRes = ctrl.setValue(90);
  assert.equal(critRes.level, "critical");
  assert.equal(critRes.crossed, true);
  assert.equal(critRes.announcement, "Threshold crossed: CRITICAL (90%)");
});
