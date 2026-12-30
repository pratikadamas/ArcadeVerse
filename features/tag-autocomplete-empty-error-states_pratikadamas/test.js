"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const mod = require("./feature.js");

test("clicking reset restores full default view and announces count politely", () => {
  const ctrl = mod.createStateController(["puzzle", "arcade", "physics", "memory"]);
  const empty = ctrl.setFiltered([]);
  assert.equal(empty.status, "empty");
  assert.equal(empty.count, 0);

  const restored = ctrl.reset();
  assert.equal(restored.status, "ready");
  assert.equal(restored.count, 4);
  assert.equal(restored.announcement, "Restored 4 tags.");
});

test("error state provides recovery message and resets cleanly", () => {
  const ctrl = mod.createStateController(["puzzle", "arcade"]);
  const err = ctrl.setError("Tag index unavailable");
  assert.equal(err.status, "error");
  assert.equal(err.message, "Tag index unavailable");

  const restored = ctrl.reset();
  assert.equal(restored.status, "ready");
  assert.equal(restored.count, 2);
});
