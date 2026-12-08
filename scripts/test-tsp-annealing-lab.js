const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  tourLength,
  twoOptStep,
  solveTwoOpt
} = require("../assets/js/tsp-annealing-lab.js");

test("2-Opt eliminates edge crossings and monotonically reduces tour length", () => {
  const cities = [
    { x: 0, y: 0 },
    { x: 10, y: 10 },
    { x: 10, y: 0 },
    { x: 0, y: 10 }
  ];
  const tour = [0, 1, 2, 3]; // Crossed diagonals
  const initialLen = tourLength(cities, tour);
  assert.ok(initialLen > 45);

  let prevLen = initialLen;
  while (twoOptStep(cities, tour)) {
    const curLen = tourLength(cities, tour);
    assert.ok(curLen < prevLen, `Tour length did not decrease: ${prevLen} -> ${curLen}`);
    prevLen = curLen;
  }

  solveTwoOpt(cities, tour, 50);
  const finalLen = tourLength(cities, tour);
  assert.ok(Math.abs(finalLen - 40) < 1e-6, `Expected uncrossed perimeter 40, got ${finalLen}`);
});

test("zero Unicode emojis in JS, CSS, and test files", () => {
  const files = [
    path.join(__dirname, "../assets/js/tsp-annealing-lab.js"),
    path.join(__dirname, "../assets/css/tsp-annealing-lab.css"),
    __filename
  ];
  const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (const file of files) {
    const content = fs.readFileSync(file, "utf8");
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${file}`);
  }
});
