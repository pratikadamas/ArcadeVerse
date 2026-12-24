const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ROOT = path.resolve(__dirname, "..");
const FILES = [
  "assets/css/chaotic-billiard-poincare.css",
  "assets/css/halbach-field-solver.css"
];
describe("Issue #4775", () => {
  it("verifies real light CSS rules exist across targets", () => {
    const combined = FILES.map(f => fs.readFileSync(path.join(ROOT, f), "utf8")).join("\n");
    assert.ok(combined.includes('[data-theme="light"]')); assert.ok(combined.includes("#0f172a"));
  });
});
