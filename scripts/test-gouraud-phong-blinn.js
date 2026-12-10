const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  barycentricWeights,
  blinnPhongShade
} = require("../assets/js/gouraud-phong-blinn.js");

test("barycentric weights sum to 1.0 and Blinn half-vector peaks at exact reflection angle", () => {
  const w = barycentricWeights(30, 40, 0, 0, 100, 0, 0, 100);
  assert.ok(w !== null);
  assert.ok(Math.abs(w.w0 + w.w1 + w.w2 - 1.0) < 1e-9);

  // Exact reflection: L = [0, 0, 1], V = [0, 0, 1], N = [0, 0, 1] -> H = N
  const peak = blinnPhongShade([0, 0, 1], [0, 0, 1], [0, 0, 1], 32);
  assert.ok(Math.abs(peak.ndoth - 1.0) < 1e-9);
  assert.ok(Math.abs(peak.specular - 1.0) < 1e-9);

  // Off-axis normal yields strictly lower specular
  const off = blinnPhongShade([0.5, 0, 0.866], [0, 0, 1], [0, 0, 1], 32);
  assert.ok(off.specular < peak.specular);
});

test("zero Unicode emojis in JS, CSS, and test files", () => {
  const files = [
    path.join(__dirname, "../assets/js/gouraud-phong-blinn.js"),
    path.join(__dirname, "../assets/css/gouraud-phong-blinn.css"),
    __filename
  ];
  const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (const file of files) {
    const content = fs.readFileSync(file, "utf8");
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${file}`);
  }
});
