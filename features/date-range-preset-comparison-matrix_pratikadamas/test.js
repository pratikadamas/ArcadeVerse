"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const mod = require("./feature.js");

test("changing one field in preset A updates only its diff row without altering preset B", () => {
  const state = mod.createMatrixState();
  const beforeB = state.getB();

  const diffAfter = state.updateA("start", "2026-01-10");
  const afterB = state.getB();

  assert.deepEqual(afterB, beforeB);

  const startRow = diffAfter.find((r) => r.field === "start");
  const inclusiveRow = diffAfter.find((r) => r.field === "inclusive");
  assert.equal(startRow.changed, true);
  assert.equal(startRow.a, "2026-01-10");
  assert.equal(startRow.b, "2026-01-01");
  assert.equal(inclusiveRow.changed, false);
});
