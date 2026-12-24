const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ROOT = path.resolve(__dirname, "..");
const FILES = [
  "games\\quantum-slide_babin\\index.html",
  "games\\quantum-slide_babin\\style.css",
  "games\\retro-space-lander_babin\\index.html",
  "games\\retro-space-lander_babin\\style.css"
];
describe("Issue #4743", () => {
  it("verifies real zoom fix is applied across targets", () => {
    const combined = FILES.map(f => fs.readFileSync(path.join(ROOT, f), "utf8")).join("\n");
    assert.ok(!/user-scalable\s*=\s*no/i.test(combined));
  });
});
