const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ROOT = path.resolve(__dirname, "..");
const FILES = [
  "assets/css/hardware-arcade-bridge.css",
  "assets/css/modal-session-timer.css"
];
describe("Issue #4767", () => {
  it("verifies real motion fix is applied across targets", () => {
    const combined = FILES.map(f => fs.readFileSync(path.join(ROOT, f), "utf8")).join("\n");
    assert.ok(combined.includes("prefers-reduced-motion: reduce")); assert.ok(combined.includes("a11y-reduced-motion"));
  });
});
