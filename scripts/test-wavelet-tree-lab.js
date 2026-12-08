const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  buildWaveletTree,
  kthSmallest,
  rangeFreq
} = require("../assets/js/wavelet-tree-lab.js");

test("kthSmallest and rangeFreq match sorted subarray slices", () => {
  const arr = [5, 1, 8, 3, 9, 2, 7, 4, 6, 3, 8, 1];
  const tree = buildWaveletTree(arr);

  for (let l = 0; l < arr.length; l++) {
    for (let r = l; r < arr.length; r++) {
      const slice = arr.slice(l, r + 1).sort((a, b) => a - b);
      for (let k = 1; k <= slice.length; k++) {
        assert.equal(
          kthSmallest(tree, l, r, k),
          slice[k - 1],
          `kthSmallest failed for [${l},${r}] k=${k}`
        );
      }
      for (let x = 0; x <= 10; x++) {
        const expectedFreq = slice.filter((v) => v === x).length;
        assert.equal(
          rangeFreq(tree, l, r, x),
          expectedFreq,
          `rangeFreq failed for [${l},${r}] x=${x}`
        );
      }
    }
  }
});

test("zero Unicode emojis in JS, CSS, and test files", () => {
  const files = [
    path.join(__dirname, "../assets/js/wavelet-tree-lab.js"),
    path.join(__dirname, "../assets/css/wavelet-tree-lab.css"),
    __filename
  ];
  const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (const file of files) {
    const content = fs.readFileSync(file, "utf8");
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${file}`);
  }
});
