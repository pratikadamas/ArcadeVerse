"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const mod = require("./feature.js");

test("making a new edit after undoing drops only the stale redo branch", () => {
  const stack = mod.createHistoryStack({ start: "2026-01-01", end: "2026-01-07" }, 10);
  stack.push({ start: "2026-01-01", end: "2026-01-14" });
  stack.push({ start: "2026-01-01", end: "2026-01-21" });

  assert.equal(stack.getCursor(), 2);
  stack.undo();
  assert.equal(stack.getCursor(), 1);
  assert.equal(stack.current().end, "2026-01-14");

  stack.push({ start: "2026-01-01", end: "2026-01-18" });
  const entries = stack.getStack();
  assert.equal(entries.length, 3);
  assert.equal(entries[0].end, "2026-01-07");
  assert.equal(entries[1].end, "2026-01-14");
  assert.equal(entries[2].end, "2026-01-18");
});
