const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  createAcousticGrid,
  helmholtzResonantFreq,
  buildHelmholtzCavity,
  stepAcousticGrid
} = require("../assets/js/helmholtz-cavity-fdtd.js");

test("Helmholtz resonant frequency scales inversely with sqrt(V) and FDTD is Courant-stable", () => {
  const f1 = helmholtzResonantFreq(343, 0.01, 0.05, 0.02);
  const f4 = helmholtzResonantFreq(343, 0.01, 0.05, 0.08);
  assert.ok(Math.abs(f4 - f1 * 0.5) < 1e-9, `Expected f4=${f1 * 0.5}, got ${f4}`);

  const grid = createAcousticGrid(48, 36, 0.5);
  buildHelmholtzCavity(grid, 6, 16);
  for (let i = 0; i < 60; i++) {
    stepAcousticGrid(grid, 10, 18, Math.sin(i * 0.2));
  }
  for (let j = 0; j < grid.p.length; j++) {
    assert.ok(Number.isFinite(grid.p[j]) && Math.abs(grid.p[j]) < 50, `Unstable pressure at ${j}: ${grid.p[j]}`);
  }
});

test("zero Unicode emojis in JS, CSS, and test files", () => {
  const files = [
    path.join(__dirname, "../assets/js/helmholtz-cavity-fdtd.js"),
    path.join(__dirname, "../assets/css/helmholtz-cavity-fdtd.css"),
    __filename
  ];
  const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (const file of files) {
    const content = fs.readFileSync(file, "utf8");
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${file}`);
  }
});
