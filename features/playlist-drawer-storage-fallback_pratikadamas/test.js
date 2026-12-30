"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const mod = require("./feature.js");

test("simulated storage throw leaves controls interactive and preserves in-memory state", () => {
  const throwingStorage = {
    getItem() { throw new Error("SecurityError: storage denied"); },
    setItem() { throw new Error("QuotaExceededError"); }
  };

  const safe = mod.createSafeStorage(throwingStorage);
  const writeRes = safe.setItem("playlist.active", "retro-mix");
  assert.equal(writeRes.persisted, false);
  assert.equal(writeRes.value, "retro-mix");

  const readVal = safe.getItem("playlist.active", "default");
  assert.equal(readVal, "retro-mix");
});
