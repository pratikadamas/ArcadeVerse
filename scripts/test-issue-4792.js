const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ROOT = path.resolve(__dirname, "..");
const FILES = [
  "assets/css/cpu-6502-emulator.css",
  "assets/css/mos6502-sandbox.css"
];
describe("Issue #4792", () => {
  it("verifies real focus CSS rules exist across targets", () => {
    const combined = FILES.map(f => fs.readFileSync(path.join(ROOT, f), "utf8")).join("\n");
    assert.ok(combined.includes(":focus-visible")); assert.ok(combined.includes("forced-colors: active"));
  });
});
