const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  buildCentroidDecomposition,
  markNode,
  queryNearestMarked
} = require("../assets/js/centroid-decomp-lab.js");

test("centroid tree height <= floor(log2(N)) + 1 on path graph", () => {
  const n = 15;
  const edges = [];
  for (let i = 0; i < n - 1; i++) edges.push([i, i + 1]);
  const cd = buildCentroidDecomposition(n, edges);
  const maxAllowed = Math.floor(Math.log2(n)) + 1;
  assert.ok(
    cd.maxDepth <= maxAllowed,
    `Expected height <= ${maxAllowed}, got ${cd.maxDepth}`
  );
});

test("nearest-marked-node distance queries return exact shortest distances", () => {
  const n = 7;
  const edges = [
    [0, 1],
    [1, 2],
    [2, 3],
    [3, 4],
    [2, 5],
    [5, 6]
  ];
  const cd = buildCentroidDecomposition(n, edges);
  markNode(cd, 0);
  markNode(cd, 6);

  assert.equal(queryNearestMarked(cd, 0), 0);
  assert.equal(queryNearestMarked(cd, 1), 1);
  assert.equal(queryNearestMarked(cd, 2), 2);
  assert.equal(queryNearestMarked(cd, 5), 1);
  assert.equal(queryNearestMarked(cd, 4), 4);
});

test("zero Unicode emojis in JS, CSS, and test files", () => {
  const files = [
    path.join(__dirname, "../assets/js/centroid-decomp-lab.js"),
    path.join(__dirname, "../assets/css/centroid-decomp-lab.css"),
    __filename
  ];
  const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (const file of files) {
    const content = fs.readFileSync(file, "utf8");
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${file}`);
  }
});
