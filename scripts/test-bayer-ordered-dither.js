const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const { generateBayerMatrix } = require("../assets/js/bayer-ordered-dither.js");

test("exact bijection 0..(N^2 - 1) in Bayer matrices of size 2, 4, 8, 16", () => {
  for (const n of [2, 4, 8, 16]) {
    const mat = generateBayerMatrix(n);
    assert.equal(mat.length, n);
    const seen = new Set();
    for (let y = 0; y < n; y++) {
      assert.equal(mat[y].length, n);
      for (let x = 0; x < n; x++) {
        seen.add(mat[y][x]);
      }
    }
    assert.equal(seen.size, n * n, `Duplicate values in ${n}x${n} Bayer matrix`);
    for (let v = 0; v < n * n; v++) {
      assert.equal(seen.has(v), true, `Missing value ${v} in ${n}x${n} Bayer matrix`);
    }
  }
});

test("zero Unicode emojis in JS, CSS, and test files", () => {
  const files = [
    path.join(__dirname, "../assets/js/bayer-ordered-dither.js"),
    path.join(__dirname, "../assets/css/bayer-ordered-dither.css"),
    __filename
  ];
  const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (const file of files) {
    const content = fs.readFileSync(file, "utf8");
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${file}`);
  }
});
