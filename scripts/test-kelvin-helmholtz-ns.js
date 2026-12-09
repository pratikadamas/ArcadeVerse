const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  createFluidGrid,
  initShearLayer,
  stepNavierStokes,
  computeDiagnostics
} = require("../assets/js/kelvin-helmholtz-ns.js");

test("inviscid step conserves circulation and enstrophy", () => {
  const grid = createFluidGrid(32, 32);
  initShearLayer(grid);

  const initial = computeDiagnostics(grid);
  for (let i = 0; i < 5; i++) {
    stepNavierStokes(grid, 0.001, 0.0, 24);
  }
  const after = computeDiagnostics(grid);

  assert.ok(
    Math.abs(after.circulation - initial.circulation) < 1e-6,
    `Circulation drifted: ${initial.circulation} -> ${after.circulation}`
  );
  const relEnstrophyDrift =
    Math.abs(after.enstrophy - initial.enstrophy) / (initial.enstrophy || 1);
  assert.ok(
    relEnstrophyDrift < 0.01,
    `Enstrophy drifted by ${(relEnstrophyDrift * 100).toFixed(3)}%`
  );
});

test("zero Unicode emojis in JS, CSS, and test files", () => {
  const files = [
    path.join(__dirname, "../assets/js/kelvin-helmholtz-ns.js"),
    path.join(__dirname, "../assets/css/kelvin-helmholtz-ns.css"),
    __filename
  ];
  const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (const file of files) {
    const content = fs.readFileSync(file, "utf8");
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${file}`);
  }
});
