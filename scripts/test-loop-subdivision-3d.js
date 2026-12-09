const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  createTetrahedron,
  createIcosahedron,
  loopSubdivide,
  computeEulerCharacteristic
} = require("../assets/js/loop-subdivision-3d.js");

test("4^k face-count growth and Euler characteristic V - E + F = 2 on Tetrahedron", () => {
  let mesh = createTetrahedron();
  for (let k = 0; k <= 3; k++) {
    const stats = computeEulerCharacteristic(mesh);
    assert.equal(stats.F, 4 * Math.pow(4, k), `Level ${k} face count mismatch`);
    assert.equal(stats.euler, 2, `Level ${k} Euler characteristic != 2`);
    mesh = loopSubdivide(mesh);
  }
});

test("4^k face-count growth and Euler characteristic V - E + F = 2 on Icosahedron", () => {
  let mesh = createIcosahedron();
  for (let k = 0; k <= 3; k++) {
    const stats = computeEulerCharacteristic(mesh);
    assert.equal(stats.F, 20 * Math.pow(4, k), `Level ${k} face count mismatch`);
    assert.equal(stats.euler, 2, `Level ${k} Euler characteristic != 2`);
    mesh = loopSubdivide(mesh);
  }
});

test("zero Unicode emojis in JS, CSS, and test files", () => {
  const files = [
    path.join(__dirname, "../assets/js/loop-subdivision-3d.js"),
    path.join(__dirname, "../assets/css/loop-subdivision-3d.css"),
    __filename
  ];
  const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (const file of files) {
    const content = fs.readFileSync(file, "utf8");
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${file}`);
  }
});
