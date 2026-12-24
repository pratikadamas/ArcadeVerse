const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ROOT = path.resolve(__dirname, "..");
const FILES = [
  "assets/css/controls-tooltip-pill.css",
  "assets/css/pause-banner-veil.css"
];
describe("Issue #4777", () => {
  it("verifies real light CSS rules exist across targets", () => {
    const combined = FILES.map(f => fs.readFileSync(path.join(ROOT, f), "utf8")).join("\n");
    assert.ok(combined.includes('[data-theme="light"]')); assert.ok(combined.includes("#0f172a"));
  });
});
