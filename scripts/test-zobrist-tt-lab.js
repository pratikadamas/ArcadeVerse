const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  createZobristTable,
  computeBoardHash,
  toggleCellHash,
  benchmarkAlphaBetaTT
} = require("../assets/js/zobrist-tt-lab.js");

test("transposition order invariance: A -> B hash equals B -> A hash", () => {
  const table = createZobristTable(9, 2, 424242);
  let hAB = 0n;
  hAB = toggleCellHash(table, hAB, 0, 0, 1); // Move A: X at 0
  hAB = toggleCellHash(table, hAB, 4, 0, 2); // Move B: O at 4

  let hBA = 0n;
  hBA = toggleCellHash(table, hBA, 4, 0, 2); // Move B: O at 4
  hBA = toggleCellHash(table, hBA, 0, 0, 1); // Move A: X at 0

  assert.equal(hAB, hBA);
  const fullHash = computeBoardHash(table, [1, 0, 0, 0, 2, 0, 0, 0, 0]);
  assert.equal(hAB, fullHash);
});

test("benchmarkAlphaBetaTT reduces nodes via TT hits", () => {
  const res = benchmarkAlphaBetaTT([0, 0, 0, 0, 0, 0, 0, 0, 0], 5);
  assert.ok(res.ttHits > 0, `Expected TT hits > 0, got ${res.ttHits}`);
  assert.ok(res.ttNodes < res.plainNodes, `Expected ttNodes (${res.ttNodes}) < plainNodes (${res.plainNodes})`);
});

test("zero Unicode emojis in JS, CSS, and test files", () => {
  const files = [
    path.join(__dirname, "../assets/js/zobrist-tt-lab.js"),
    path.join(__dirname, "../assets/css/zobrist-tt-lab.css"),
    __filename
  ];
  const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (const file of files) {
    const content = fs.readFileSync(file, "utf8");
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${file}`);
  }
});
