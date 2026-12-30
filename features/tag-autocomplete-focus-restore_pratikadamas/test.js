"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const mod = require("./feature.js");

test("opening from a non-first control and pressing Escape restores focus to that same control when connected", () => {
  const coordinator = mod.createFocusCoordinator();
  let focusedId = null;

  const firstControl = { id: "tag-first", isConnected: true, focus: () => { focusedId = "tag-first"; } };
  const thirdControl = { id: "tag-third", isConnected: true, focus: () => { focusedId = "tag-third"; } };

  coordinator.open(thirdControl);
  const restored = coordinator.close("escape");

  assert.equal(restored, thirdControl);
  assert.equal(focusedId, "tag-third");
  assert.notEqual(focusedId, firstControl.id);
});

test("does not focus disconnected trigger element on Escape", () => {
  const coordinator = mod.createFocusCoordinator();
  let focused = false;
  const detachedControl = { id: "tag-detached", isConnected: false, focus: () => { focused = true; } };

  coordinator.open(detachedControl);
  const restored = coordinator.close("escape");

  assert.equal(restored, null);
  assert.equal(focused, false);
});
