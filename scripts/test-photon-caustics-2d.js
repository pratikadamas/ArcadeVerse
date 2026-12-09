const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const { refractVector } = require("../assets/js/photon-caustics-2d.js");

test("Snell's law n1*sin(theta1) == n2*sin(theta2)", () => {
  const n1 = 1.0;
  const n2 = 1.5;
  const nx = 0;
  const ny = 1;

  for (const deg of [10, 30, 45, 60]) {
    const rad = (deg * Math.PI) / 180;
    const dx = Math.sin(rad);
    const dy = -Math.cos(rad);
    const res = refractVector(dx, dy, nx, ny, n1, n2);
    assert.equal(res.tir, false);

    const sin1 = Math.abs(dx);
    const sin2 = Math.abs(res.x);
    assert.ok(
      Math.abs(n1 * sin1 - n2 * sin2) < 1e-9,
      `Snell violation at ${deg} deg: ${n1 * sin1} vs ${n2 * sin2}`
    );
  }
});

test("Total Internal Reflection (TIR) when exceeding critical angle", () => {
  const n1 = 1.5;
  const n2 = 1.0;
  // Critical angle is arcsin(1.0 / 1.5) ~= 41.81 deg; test at 60 deg
  const rad = (60 * Math.PI) / 180;
  const dx = Math.sin(rad);
  const dy = -Math.cos(rad);
  const res = refractVector(dx, dy, 0, 1, n1, n2);
  assert.equal(res.tir, true, "Expected Total Internal Reflection at 60 deg");
  assert.ok(res.y > 0, "Reflected ray should bounce back into n1 medium");
});

test("zero Unicode emojis in JS, CSS, and test files", () => {
  const files = [
    path.join(__dirname, "../assets/js/photon-caustics-2d.js"),
    path.join(__dirname, "../assets/css/photon-caustics-2d.css"),
    __filename
  ];
  const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (const file of files) {
    const content = fs.readFileSync(file, "utf8");
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${file}`);
  }
});
