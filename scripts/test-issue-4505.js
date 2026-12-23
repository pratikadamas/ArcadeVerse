const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const FILE = path.resolve(__dirname, "..", "assets/css/pages.css");
describe("Issue #4505", () => {
  it("applies real targeted CSS rules without generic stubs", () => {
    const css = fs.readFileSync(FILE, "utf8");
    assert.ok(css.includes(".podium-container"), "Missing " + ".podium-container");
    assert.ok(css.includes(".podium-1"), "Missing " + ".podium-1");
    assert.ok(css.includes(".podium-gh-btn:focus-visible"), "Missing " + ".podium-gh-btn:focus-visible");
    assert.ok(css.includes("[data-theme=\"light\"] .podium-card"), "Missing " + "[data-theme=\"light\"] .podium-card");
    assert.ok(!css.includes("av-ux-4505-panel"));
  });
});
