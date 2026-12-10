const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  normalizeDifficulty,
  matchesFilter,
  filterGamesList
} = require("../assets/js/input-filter-chips.js");

test("filter predicate handles missing, mixed-case, and valid difficulty fields", () => {
  const games = [
    { id: "g1", difficulty: "Easy" },
    { id: "g2", difficulty: "MEDIUM" },
    { id: "g3", difficulty: "hard" },
    { id: "g4" },
    { id: "g5", difficulty: null },
    { id: "g6", difficulty: "unknown" }
  ];

  assert.equal(normalizeDifficulty(games[0]), "easy");
  assert.equal(normalizeDifficulty(games[3]), "");
  assert.equal(normalizeDifficulty(games[4]), "");
  assert.equal(normalizeDifficulty(games[5]), "");

  assert.equal(filterGamesList(games, "all").length, 6);
  assert.deepEqual(
    filterGamesList(games, "easy").map((g) => g.id),
    ["g1"]
  );
  assert.deepEqual(
    filterGamesList(games, "medium").map((g) => g.id),
    ["g2"]
  );
  assert.deepEqual(
    filterGamesList(games, "hard").map((g) => g.id),
    ["g3"]
  );
  assert.equal(matchesFilter(games[3], "easy"), false);
});

test("zero Unicode emojis in JS, CSS, and test files", () => {
  const files = [
    path.join(__dirname, "../assets/js/input-filter-chips.js"),
    path.join(__dirname, "../assets/css/input-filter-chips.css"),
    __filename
  ];
  const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (const file of files) {
    const content = fs.readFileSync(file, "utf8");
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${file}`);
  }
});
