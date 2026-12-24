const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ROOT = path.resolve(__dirname, "..");
const FILES = [
  "games\\robo-factory_mistu7debnath\\index.html",
  "games\\robo-factory_mistu7debnath\\style.css",
  "games\\solar-flare_babin\\index.html",
  "games\\solar-flare_babin\\style.css"
];
describe("Issue #4744", () => {
  it("verifies real zoom fix is applied across targets", () => {
    const combined = FILES.map(f => fs.readFileSync(path.join(ROOT, f), "utf8")).join("\n");
    assert.ok(!/user-scalable\s*=\s*no/i.test(combined));
  });
});
