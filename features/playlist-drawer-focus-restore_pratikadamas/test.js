"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const mod = require("./feature.js");

test("opening from a non-first control and pressing Escape restores focus to that same control when connected", () => {
  const coordinator = mod.createFocusCoordinator();
  let focusedId = null;

  const firstBtn = { id: "first", isConnected: true, focus: () => { focusedId = "first"; } };
  const thirdBtn = { id: "third", isConnected: true, focus: () => { focusedId = "third"; } };

  coordinator.open(thirdBtn);
  const restored = coordinator.close("escape");

  assert.equal(restored, thirdBtn);
  assert.equal(focusedId, "third");
  assert.notEqual(focusedId, firstBtn.id);
});

test("does not focus disconnected trigger element on Escape", () => {
  const coordinator = mod.createFocusCoordinator();
  let focused = false;
  const detachedBtn = { id: "detached", isConnected: false, focus: () => { focused = true; } };

  coordinator.open(detachedBtn);
  const restored = coordinator.close("escape");

  assert.equal(restored, null);
  assert.equal(focused, false);
});
