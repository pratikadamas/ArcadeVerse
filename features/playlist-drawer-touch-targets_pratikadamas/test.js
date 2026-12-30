"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const mod = require("./feature.js");

test("bounding box width and height meet 44x44px guidance without overlapping neighboring controls", () => {
  const btnA = mod.enforceTouchTarget({ width: 32, height: 32 });
  const btnB = mod.enforceTouchTarget({ width: 48, height: 40 });

  assert.equal(btnA.width, 44);
  assert.equal(btnA.height, 44);
  assert.equal(btnA.meetsGuidance, true);
  assert.equal(btnB.width, 48);
  assert.equal(btnB.height, 44);
  assert.equal(btnB.meetsGuidance, true);

  const boxA = { x: 0, y: 0, width: btnA.width, height: btnA.height };
  const boxB = { x: 52, y: 0, width: btnB.width, height: btnB.height };
  assert.equal(mod.boxesOverlap(boxA, boxB), false);
});
