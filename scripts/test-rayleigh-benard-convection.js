const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  createConvectionGrid,
  stepConvection,
  computeThermalStats
} = require("../assets/js/rayleigh-benard-convection.js");

test("thermal conduction stability at low Ra and zero NaN blow-up under CFL bounds", () => {
  const grid = createConvectionGrid(32, 16, { ra: 200, pr: 1.0 });
  for (let i = 0; i < 40; i++) {
    stepConvection(grid, 0.0001);
  }
  const stats = computeThermalStats(grid);
  assert.equal(stats.hasNaN, false, "NaN/Infinity detected in convection grid");
  assert.ok(Number.isFinite(stats.kineticEnergy), "Kinetic energy is not finite");
});

test("zero Unicode emojis in JS, CSS, and test files", () => {
  const files = [
    path.join(__dirname, "../assets/js/rayleigh-benard-convection.js"),
    path.join(__dirname, "../assets/css/rayleigh-benard-convection.css"),
    __filename
  ];
  const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (const file of files) {
    const content = fs.readFileSync(file, "utf8");
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${file}`);
  }
});
