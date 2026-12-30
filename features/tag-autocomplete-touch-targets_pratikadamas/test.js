"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const mod = require("./feature.js");

test("bounding box width and height meet 44x44px guidance without overlapping neighboring controls", () => {
  const chipA = mod.enforceTouchTarget({ width: 32, height: 32 });
  const chipB = mod.enforceTouchTarget({ width: 48, height: 40 });

  assert.equal(chipA.width, 44);
  assert.equal(chipA.height, 44);
  assert.equal(chipA.meetsGuidance, true);
  assert.equal(chipB.width, 48);
  assert.equal(chipB.height, 44);
  assert.equal(chipB.meetsGuidance, true);

  const boxA = { x: 0, y: 0, width: chipA.width, height: chipA.height };
  const boxB = { x: 52, y: 0, width: chipB.width, height: chipB.height };
  assert.equal(mod.boxesOverlap(boxA, boxB), false);
});
