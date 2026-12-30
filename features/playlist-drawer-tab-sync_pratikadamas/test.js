"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const mod = require("./feature.js");

test("updating storage key in one tab refreshes indicator in the other without full reload", () => {
  const listeners = new Set();
  const fakeWindow = {
    addEventListener(name, fn) {
      if (name === "storage") listeners.add(fn);
    },
    removeEventListener(name, fn) {
      if (name === "storage") listeners.delete(fn);
    },
    dispatchStorage(evt) {
      listeners.forEach((fn) => fn(evt));
    }
  };

  let indicatorText = "none";
  const sync = mod.init(fakeWindow, "arcade.playlist.active", (val) => {
    indicatorText = val;
  });

  fakeWindow.dispatchStorage({ key: "arcade.playlist.active", newValue: "Favorites" });
  assert.equal(indicatorText, "Favorites");
  assert.equal(sync.getActiveValue(), "Favorites");

  mod.destroy();
  assert.equal(listeners.size, 0);
});
