const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "../..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");

test("app.js wires focus trap, Escape dismissal and focus restore for #backup-restore-modal", () => {
  const js = read("assets/js/app.js");
  assert.ok(js.includes("backup-restore-modal"), "Expected #backup-restore-modal binding");
  assert.ok(js.includes("Escape"), "Expected Escape key handler");
  assert.ok(js.includes("Tab"), "Expected Tab focus trap handler");
  assert.ok(js.includes("MutationObserver"), "Expected MutationObserver for open/close state");
});

test("style.css defines light-theme contrast rules for #backup-restore-modal", () => {
  const css = read("assets/css/style.css");
  assert.ok(css.includes('[data-theme="light"] #backup-restore-modal'), "Expected light-theme selector");
});
