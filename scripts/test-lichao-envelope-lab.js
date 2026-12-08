const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  createLiChaoTree,
  addLine,
  query
} = require("../assets/js/lichao-envelope-lab.js");

test("Li Chao Tree query matches brute-force min_i(m_i * x + b_i)", () => {
  const tree = createLiChaoTree(-50, 50);
  const lines = [
    [2, 10],
    [-1, 5],
    [0.5, -3],
    [-3, -20],
    [4, -35],
    [0, 2]
  ];

  for (const [m, b] of lines) {
    addLine(tree, m, b);
  }

  for (let x = -50; x <= 50; x++) {
    let brute = Infinity;
    for (const [m, b] of lines) {
      const val = m * x + b;
      if (val < brute) brute = val;
    }
    const got = query(tree, x);
    assert.ok(
      Math.abs(got - brute) < 1e-9,
      `Mismatch at x=${x}: LiChao=${got} vs brute=${brute}`
    );
  }
});

test("zero Unicode emojis in JS, CSS, and test files", () => {
  const files = [
    path.join(__dirname, "../assets/js/lichao-envelope-lab.js"),
    path.join(__dirname, "../assets/css/lichao-envelope-lab.css"),
    __filename
  ];
  const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (const file of files) {
    const content = fs.readFileSync(file, "utf8");
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${file}`);
  }
});
