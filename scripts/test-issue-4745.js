const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ROOT = path.resolve(__dirname, "..");
const FILES = [
  "games\\time-warp_mistu7debnath\\index.html",
  "games\\time-warp_mistu7debnath\\style.css",
  "games\\wave-rider_babin\\index.html",
  "games\\wave-rider_babin\\style.css"
];
describe("Issue #4745", () => {
  it("verifies real zoom fix is applied across targets", () => {
    const combined = FILES.map(f => fs.readFileSync(path.join(ROOT, f), "utf8")).join("\n");
    assert.ok(!/user-scalable\s*=\s*no/i.test(combined));
  });
});
