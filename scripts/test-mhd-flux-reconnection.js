const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  createMhdGrid,
  stepMhd,
  computeMhdDiagnostics
} = require("../assets/js/mhd-flux-reconnection.js");

test("divergence-free B (div B ~ 0) and magnetic energy decay under positive resistivity", () => {
  const grid = createMhdGrid(32, 32, { eta: 0.005, nu: 0.001 });
  const initial = computeMhdDiagnostics(grid);
  assert.ok(initial.maxDivB < 1e-10, `Initial div B too large: ${initial.maxDivB}`);

  for (let i = 0; i < 25; i++) {
    stepMhd(grid, 0.0005);
  }
  const after = computeMhdDiagnostics(grid);
  assert.ok(after.maxDivB < 1e-10, `After div B too large: ${after.maxDivB}`);
  assert.ok(
    after.magneticEnergy < initial.magneticEnergy,
    `Expected magnetic energy decay: ${initial.magneticEnergy} -> ${after.magneticEnergy}`
  );
});

test("zero Unicode emojis in JS, CSS, and test files", () => {
  const files = [
    path.join(__dirname, "../assets/js/mhd-flux-reconnection.js"),
    path.join(__dirname, "../assets/css/mhd-flux-reconnection.css"),
    __filename
  ];
  const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (const file of files) {
    const content = fs.readFileSync(file, "utf8");
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${file}`);
  }
});
