const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  buildIntegralImage,
  boxSum,
  guidedFilter
} = require("../assets/js/guided-filter-retinex.js");

test("O(1) integral-image boxSum matches naive rectangle sum", () => {
  const w = 12;
  const h = 10;
  const data = new Float64Array(w * h);
  for (let i = 0; i < data.length; i++) {
    data[i] = ((i * 7) % 13) / 13.0;
  }
  const sat = buildIntegralImage(data, w, h);

  const rects = [
    [0, 0, 11, 9],
    [2, 3, 7, 8],
    [5, 5, 5, 5],
    [0, 4, 3, 9]
  ];

  for (const [x0, y0, x1, y1] of rects) {
    let naive = 0;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        naive += data[y * w + x];
      }
    }
    const fast = boxSum(sat, w, h, x0, y0, x1, y1);
    assert.ok(Math.abs(fast - naive) < 1e-9, `Mismatch for [${x0},${y0},${x1},${y1}]: ${fast} vs ${naive}`);
  }
});

test("guidedFilter preserves flat-region invariance", () => {
  const w = 16;
  const h = 16;
  const cVal = 0.42;
  const flat = new Float64Array(w * h).fill(cVal);
  const q = guidedFilter(flat, flat, w, h, 3, 0.01);
  for (let i = 0; i < q.length; i++) {
    assert.ok(Math.abs(q[i] - cVal) < 1e-9, `Flat invariance violated at ${i}: ${q[i]}`);
  }
});

test("zero Unicode emojis in JS, CSS, and test files", () => {
  const files = [
    path.join(__dirname, "../assets/js/guided-filter-retinex.js"),
    path.join(__dirname, "../assets/css/guided-filter-retinex.css"),
    __filename
  ];
  const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (const file of files) {
    const content = fs.readFileSync(file, "utf8");
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${file}`);
  }
});
