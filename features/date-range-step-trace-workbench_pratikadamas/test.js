"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const mod = require("./feature.js");

test("stepping back restores exact previous state without mutating later recorded snapshots", () => {
  const wb = mod.createWorkbench("2026-03-20", "2026-02-01");
  const s0 = wb.current();
  const s1 = wb.stepForward();
  const s2 = wb.stepForward();
  const s3 = wb.stepForward();

  assert.equal(s0.step, 0);
  assert.equal(s1.start, "2026-02-01");
  assert.equal(s2.end, "2026-03-03");
  assert.equal(s3.days, 31);

  const backTo2 = wb.stepBackward();
  assert.deepEqual(backTo2, s2);
  assert.deepEqual(wb.getSnapshot(3), s3);
  assert.equal(Object.isFrozen(s3), true);
});
