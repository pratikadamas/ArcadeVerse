"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const mod = require("./feature.js");

test("every interactive control is reachable via Tab and activates cleanly via Enter or Space", () => {
  const ctrl = mod.createDrillController();
  const visited = [];

  for (let i = 0; i < mod.ACTIONS.length; i += 1) {
    visited.push(ctrl.getState().focusIndex);
    const res = ctrl.activateKey(i % 2 === 0 ? "Enter" : " ");
    assert.ok(res);
    assert.ok(res.announcement.length > 0);
    ctrl.tabNext();
  }

  assert.deepEqual(visited, [0, 1, 2, 3]);
});
