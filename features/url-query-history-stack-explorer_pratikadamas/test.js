"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const mod = require("./feature.js");

test("making a new edit after undoing drops only the stale redo branch", () => {
  const stack = mod.createHistoryStack("?page=1", 10);
  stack.push("?page=2");
  stack.push("?page=3");

  assert.equal(stack.getCursor(), 2);
  stack.undo();
  assert.equal(stack.getCursor(), 1);
  assert.equal(stack.current(), "?page=2");

  stack.push("?page=4");
  assert.deepEqual(stack.getStack(), ["?page=1", "?page=2", "?page=4"]);
});
