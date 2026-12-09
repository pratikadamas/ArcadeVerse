const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  wagnerFischerDistance,
  createLevenshteinNFA
} = require("../assets/js/levenshtein-automaton-lab.js");

test("Levenshtein NFA acceptance agrees with Wagner-Fischer DP matrix for k=1 and k=2", () => {
  const term = "automaton";
  const words = [
    "automaton",
    "automton",   // 1 deletion
    "automaaton", // 1 insertion
    "autonaton",  // 1 substitution
    "automtn",    // 2 deletions
    "autoxatxn",  // 2 substitutions
    "automobile", // > 2 edits
    "arcade"      // > 2 edits
  ];

  for (const k of [1, 2]) {
    const nfa = createLevenshteinNFA(term, k);
    for (const w of words) {
      const dpDist = wagnerFischerDistance(term, w).distance;
      assert.equal(
        nfa.accepts(w),
        dpDist <= k,
        `Mismatch for "${w}" at k=${k}: NFA=${nfa.accepts(w)}, DP=${dpDist}`
      );
    }
  }
});

test("zero Unicode emojis in JS, CSS, and test files", () => {
  const files = [
    path.join(__dirname, "../assets/js/levenshtein-automaton-lab.js"),
    path.join(__dirname, "../assets/css/levenshtein-automaton-lab.css"),
    __filename
  ];
  const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (const file of files) {
    const content = fs.readFileSync(file, "utf8");
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${file}`);
  }
});
