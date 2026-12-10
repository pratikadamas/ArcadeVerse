const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  SHORTCUTS,
  isTextInputElement,
  shouldTriggerCheatSheet
} = require("../assets/js/shortcuts-cheatsheet-modal.js");

test("input-focus guard ignores text inputs and triggers on ? elsewhere", () => {
  assert.equal(isTextInputElement({ tagName: "INPUT" }), true);
  assert.equal(isTextInputElement({ tagName: "TEXTAREA" }), true);
  assert.equal(isTextInputElement({ tagName: "DIV", isContentEditable: true }), true);
  assert.equal(isTextInputElement({ tagName: "BODY" }), false);

  assert.equal(shouldTriggerCheatSheet({ key: "?" }, { tagName: "INPUT" }), false);
  assert.equal(shouldTriggerCheatSheet({ key: "?" }, { tagName: "TEXTAREA" }), false);
  assert.equal(shouldTriggerCheatSheet({ key: "?" }, { tagName: "BODY" }), true);
  assert.equal(shouldTriggerCheatSheet({ key: "a" }, { tagName: "BODY" }), false);
});

test("shortcut list schema has valid keys, description, and category", () => {
  assert.ok(Array.isArray(SHORTCUTS) && SHORTCUTS.length >= 4);
  for (const s of SHORTCUTS) {
    assert.ok(typeof s.keys === "string" && s.keys.length > 0);
    assert.ok(typeof s.description === "string" && s.description.length > 0);
    assert.ok(typeof s.category === "string" && s.category.length > 0);
  }
});

test("zero Unicode emojis in JS, CSS, and test files", () => {
  const files = [
    path.join(__dirname, "../assets/js/shortcuts-cheatsheet-modal.js"),
    path.join(__dirname, "../assets/css/shortcuts-cheatsheet-modal.css"),
    __filename
  ];
  const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (const file of files) {
    const content = fs.readFileSync(file, "utf8");
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${file}`);
  }
});
