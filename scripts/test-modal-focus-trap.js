const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  filterFocusableElements,
  getNextFocusIndex
} = require("../assets/js/modal-focus-trap.js");

test("getNextFocusIndex wraps around cleanly for Tab and Shift+Tab", () => {
  assert.equal(getNextFocusIndex(0, 3, false), 1);
  assert.equal(getNextFocusIndex(2, 3, false), 0);
  assert.equal(getNextFocusIndex(0, 3, true), 2);
  assert.equal(getNextFocusIndex(2, 3, true), 1);
  assert.equal(getNextFocusIndex(-1, 3, false), 0);
  assert.equal(getNextFocusIndex(-1, 3, true), 2);
  assert.equal(getNextFocusIndex(0, 0, false), -1);
});

test("filterFocusableElements excludes disabled, hidden, and negative-tabIndex elements", () => {
  const mockEls = [
    { id: "ok1", disabled: false, hidden: false, tabIndex: 0 },
    { id: "dis", disabled: true, hidden: false, tabIndex: 0 },
    { id: "hid", disabled: false, hidden: true, tabIndex: 0 },
    { id: "neg", disabled: false, hidden: false, tabIndex: -1 },
    { id: "invis", disabled: false, hidden: false, visible: false },
    { id: "ok2", disabled: false, hidden: false, tabIndex: 0 }
  ];

  const filtered = filterFocusableElements(mockEls);
  assert.deepEqual(
    filtered.map((e) => e.id),
    ["ok1", "ok2"]
  );
});

test("zero Unicode emojis in JS, CSS, and test files", () => {
  const files = [
    path.join(__dirname, "../assets/js/modal-focus-trap.js"),
    path.join(__dirname, "../assets/css/modal-focus-trap.css"),
    __filename
  ];
  const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (const file of files) {
    const content = fs.readFileSync(file, "utf8");
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${file}`);
  }
});
