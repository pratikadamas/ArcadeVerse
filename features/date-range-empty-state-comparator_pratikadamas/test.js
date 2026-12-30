"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const mod = require("./feature.js");

test("explicit zero value never renders as missing or empty", () => {
  const zeroRes = mod.classifyField({ offsetDays: 0 }, "offsetDays");
  assert.equal(zeroRes.kind, "explicit-zero");
  assert.equal(zeroRes.display, "0");
  assert.equal(zeroRes.isEmpty, false);

  const emptyRes = mod.classifyField({ emptyLabel: "" }, "emptyLabel");
  assert.equal(emptyRes.kind, "empty-string");
  assert.equal(emptyRes.isEmpty, true);

  const nullRes = mod.classifyField({ nullBound: null }, "nullBound");
  assert.equal(nullRes.kind, "null");
  assert.equal(nullRes.isEmpty, true);

  const omittedRes = mod.classifyField({}, "omittedKey");
  assert.equal(omittedRes.kind, "omitted");
  assert.equal(omittedRes.isEmpty, true);
});
