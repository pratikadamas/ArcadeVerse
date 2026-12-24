const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ROOT = path.resolve(__dirname, "..");
const FILES = [
  "assets/css/badge-color-studio.css",
  "assets/css/game-screenshot.css"
];
describe("Issue #4791", () => {
  it("verifies real focus CSS rules exist across targets", () => {
    const combined = FILES.map(f => fs.readFileSync(path.join(ROOT, f), "utf8")).join("\n");
    assert.ok(combined.includes(":focus-visible")); assert.ok(combined.includes("forced-colors: active"));
  });
});
