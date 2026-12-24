const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ROOT = path.resolve(__dirname, "..");
const FILES = [
  "assets/css/a11y-font-switcher.css",
  "assets/css/marquee-header.css"
];
describe("Issue #4789", () => {
  it("verifies real focus CSS rules exist across targets", () => {
    const combined = FILES.map(f => fs.readFileSync(path.join(ROOT, f), "utf8")).join("\n");
    assert.ok(combined.includes(":focus-visible")); assert.ok(combined.includes("forced-colors: active"));
  });
});
