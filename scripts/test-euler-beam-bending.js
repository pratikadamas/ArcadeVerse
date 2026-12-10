const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const { solveBeamFEM } = require("../assets/js/euler-beam-bending.js");

test("cantilever tip deflection matches analytical P*L^3 / (3*E*I) within < 0.1%", () => {
  const P = 120;
  const L = 2.0;
  const EI = 1000.0;
  const numEl = 12;

  const res = solveBeamFEM({
    numElements: numEl,
    L,
    EI,
    supportType: "cantilever",
    loads: [{ nodeIdx: numEl, force: -P }]
  });

  const analytical = (P * Math.pow(L, 3)) / (3 * EI);
  const femTip = Math.abs(res.deflections[numEl]);
  const relErr = Math.abs(femTip - analytical) / analytical;

  assert.ok(
    relErr < 0.001,
    `Expected tip deflection ${analytical}, got ${femTip} (err ${(relErr * 100).toFixed(4)}%)`
  );
});

test("zero Unicode emojis in JS, CSS, and test files", () => {
  const files = [
    path.join(__dirname, "../assets/js/euler-beam-bending.js"),
    path.join(__dirname, "../assets/css/euler-beam-bending.css"),
    __filename
  ];
  const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (const file of files) {
    const content = fs.readFileSync(file, "utf8");
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${file}`);
  }
});
