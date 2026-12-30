"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const mod = require("./feature.js");

test("stepping back restores exact previous state without mutating later recorded snapshots", () => {
  const wb = mod.createWorkbench("?b=2&a=1&empty=");
  const s0 = wb.current();
  const s1 = wb.stepForward();
  const s2 = wb.stepForward();

  assert.equal(s0.query, "?b=2&a=1&empty=");
  assert.equal(s1.query, "?b=2&a=1");
  assert.equal(s2.query, "?a=1&b=2");

  const backTo1 = wb.stepBackward();
  assert.deepEqual(backTo1, s1);
  assert.deepEqual(wb.getSnapshot(2), s2);
  assert.equal(Object.isFrozen(s2), true);
});
