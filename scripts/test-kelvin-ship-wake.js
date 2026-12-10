const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  KELVIN_HALF_ANGLE_DEG,
  computeWakeCuspHalfAngleDeg,
  evaluateWakeElevation
} = require("../assets/js/kelvin-ship-wake.js");

test("low-Froude wake cusp half-angle approaches arcsin(1/3) ~ 19.47 deg", () => {
  const expected = (Math.asin(1 / 3) * 180) / Math.PI;
  assert.ok(Math.abs(KELVIN_HALF_ANGLE_DEG - 19.47122) < 1e-4);
  assert.ok(Math.abs(computeWakeCuspHalfAngleDeg(0.35) - expected) < 1e-6);
  assert.ok(computeWakeCuspHalfAngleDeg(1.8) < expected, "High Froude should narrow cusp");

  const elev = evaluateWakeElevation(40, 5, 0.4, 0);
  assert.ok(Number.isFinite(elev));
});

test("zero Unicode emojis in JS, CSS, and test files", () => {
  const files = [
    path.join(__dirname, "../assets/js/kelvin-ship-wake.js"),
    path.join(__dirname, "../assets/css/kelvin-ship-wake.css"),
    __filename
  ];
  const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (const file of files) {
    const content = fs.readFileSync(file, "utf8");
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${file}`);
  }
});
