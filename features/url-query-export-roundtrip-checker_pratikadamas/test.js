"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const mod = require("./feature.js");

test("re-importing an unmodified export produces an identical normalized state object", () => {
  const initial = mod.normalizeState(mod.DEFAULT_STATE);
  const serialized = mod.exportState(initial);
  const imported = mod.importState(serialized);

  assert.equal(imported.ok, true);
  assert.deepEqual(imported.state, initial);
});

test("malformed JSON or invalid query schema is rejected cleanly", () => {
  assert.equal(mod.importState("{bad").ok, false);
  assert.equal(mod.importState('{"query":"no-leading-q"}').ok, false);
});
