const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  createWhiteNoise,
  computeHannKernel,
  computeLIC
} = require("../assets/js/lic-vector-field.js");

test("computeHannKernel returns normalized weights summing to 1.0", () => {
  for (const phase of [0, 0.25, 0.5, 0.75]) {
    const k = computeHannKernel(8, phase);
    assert.equal(k.length, 17);
    let sum = 0;
    for (let i = 0; i < k.length; i++) {
      assert.ok(k[i] >= 0, `Negative weight at ${i}: ${k[i]}`);
      sum += k[i];
    }
    assert.ok(Math.abs(sum - 1.0) < 1e-9, `Kernel sum ${sum} != 1.0`);
  }
});

test("computeLIC produces bounded [0, 255] luminance with non-zero variance", () => {
  const w = 32;
  const h = 32;
  const noise = createWhiteNoise(w, h, 42);
  const poles = [
    { x: 10, y: 16, type: "vortex", strength: 1.0 },
    { x: 22, y: 16, type: "sink", strength: 1.0 }
  ];
  const lic = computeLIC(w, h, noise, poles, 6, 0.1);
  assert.equal(lic.length, w * h);
  let min = 255;
  let max = 0;
  for (let i = 0; i < lic.length; i++) {
    assert.ok(lic[i] >= 0 && lic[i] <= 255, `Out of bounds luminance ${lic[i]}`);
    if (lic[i] < min) min = lic[i];
    if (lic[i] > max) max = lic[i];
  }
  assert.ok(max > min, "Expected non-constant LIC output");
});

test("zero Unicode emojis in JS, CSS, and test files", () => {
  const files = [
    path.join(__dirname, "../assets/js/lic-vector-field.js"),
    path.join(__dirname, "../assets/css/lic-vector-field.css"),
    __filename
  ];
  const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (const file of files) {
    const content = fs.readFileSync(file, "utf8");
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${file}`);
  }
});
