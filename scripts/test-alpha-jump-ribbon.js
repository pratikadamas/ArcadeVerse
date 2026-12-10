const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  getInitialBucket,
  buildAlphaAvailabilityMap
} = require("../assets/js/alpha-jump-ribbon.js");

test("initial-letter bucketing and non-alpha # grouping", () => {
  assert.equal(getInitialBucket("arcade"), "A");
  assert.equal(getInitialBucket("  Zelda"), "Z");
  assert.equal(getInitialBucket("2048"), "#");
  assert.equal(getInitialBucket("!Quest"), "#");
  assert.equal(getInitialBucket(""), "#");

  const games = [
    { id: "g1", title: "Asteroid Miner" },
    { id: "g2", title: "aqueduct" },
    { id: "g3", title: "2048" },
    { id: "g4", title: "3D Maze" }
  ];

  const map = buildAlphaAvailabilityMap(games);
  assert.equal(map.counts.A, 2);
  assert.equal(map.counts["#"], 2);
  assert.equal(map.counts.Z, 0);
  assert.deepEqual(
    map.buckets.A.map((g) => g.id),
    ["g1", "g2"]
  );
  assert.deepEqual(
    map.buckets["#"].map((g) => g.id),
    ["g3", "g4"]
  );
});

test("zero Unicode emojis in JS, CSS, and test files", () => {
  const files = [
    path.join(__dirname, "../assets/js/alpha-jump-ribbon.js"),
    path.join(__dirname, "../assets/css/alpha-jump-ribbon.css"),
    __filename
  ];
  const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (const file of files) {
    const content = fs.readFileSync(file, "utf8");
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${file}`);
  }
});
