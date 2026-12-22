const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");
test("docs.html loads theme-amber-terminal.css exactly once", () => {
  const matches = read("docs.html").match(/theme-amber-terminal\.css/g) || [];
  assert.equal(matches.length, 1);
});
test("navbar.js tracks .docs-content scrollTop for #back-to-top-btn", () => {
  const js = read("assets/js/navbar.js");
  assert.ok(js.includes(".docs-content"));
  assert.ok(js.includes("scrollTop"));
});
