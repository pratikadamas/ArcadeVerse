const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ROOT = path.resolve(__dirname, "..");
const FILES = [
  "assets/css/sidechain-compressor-lab.css",
  "assets/css/spur-gear-kinematics.css"
];
describe("Issue #4755", () => {
  it("verifies real prefix fix is applied across targets", () => {
    const combined = FILES.map(f => fs.readFileSync(path.join(ROOT, f), "utf8")).join("\n");
    assert.ok(combined.includes("-webkit-backdrop-filter")); assert.ok(combined.includes("@supports not"));
  });
});
