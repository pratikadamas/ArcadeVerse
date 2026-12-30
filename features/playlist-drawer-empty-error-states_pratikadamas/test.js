"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const mod = require("./feature.js");

test("clicking reset restores full default view and announces count politely", () => {
  const ctrl = mod.createStateController(["Favorites", "Retro Classics", "Puzzle Mix"]);
  const empty = ctrl.setFiltered([]);
  assert.equal(empty.status, "empty");
  assert.equal(empty.count, 0);

  const restored = ctrl.reset();
  assert.equal(restored.status, "ready");
  assert.equal(restored.count, 3);
  assert.equal(restored.announcement, "Restored 3 playlists.");
});

test("error state provides recovery message and resets cleanly", () => {
  const ctrl = mod.createStateController(["Favorites", "Retro Classics"]);
  const err = ctrl.setError("Network timeout");
  assert.equal(err.status, "error");
  assert.equal(err.message, "Network timeout");

  const restored = ctrl.reset();
  assert.equal(restored.status, "ready");
  assert.equal(restored.count, 2);
});
