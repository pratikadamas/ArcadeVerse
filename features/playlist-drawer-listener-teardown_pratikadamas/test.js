"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const mod = require("./feature.js");

test("calling destroy and init 10 times fires each handler only once per user action", () => {
  const listeners = new Map();
  const fakeTarget = {
    addEventListener(name, fn) {
      if (!listeners.has(name)) listeners.set(name, new Set());
      listeners.get(name).add(fn);
    },
    removeEventListener(name, fn) {
      if (listeners.has(name)) listeners.get(name).delete(fn);
    },
    dispatch(name, evt) {
      if (!listeners.has(name)) return;
      listeners.get(name).forEach((fn) => fn(evt));
    }
  };

  let callCount = 0;
  for (let i = 0; i < 10; i += 1) {
    mod.destroy();
    mod.init(fakeTarget, () => { callCount += 1; });
  }

  fakeTarget.dispatch("keydown", { key: "Escape" });
  assert.equal(callCount, 1);
  mod.destroy();
  assert.equal(listeners.get("keydown").size, 0);
});
