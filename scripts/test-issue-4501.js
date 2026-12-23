const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const FILE = path.resolve(__dirname, "..", "assets/css/style.css");
describe("Issue #4501", () => {
  it("applies real targeted CSS rules without generic stubs", () => {
    const css = fs.readFileSync(FILE, "utf8");
    assert.ok(css.includes(".game-card-skeleton"), "Missing " + ".game-card-skeleton");
    assert.ok(css.includes("@keyframes av-skeleton-shimmer"), "Missing " + "@keyframes av-skeleton-shimmer");
    assert.ok(css.includes("prefers-reduced-motion: reduce"), "Missing " + "prefers-reduced-motion: reduce");
    assert.ok(css.includes("[data-theme=\"light\"] .game-card-skeleton"), "Missing " + "[data-theme=\"light\"] .game-card-skeleton");
    assert.ok(!css.includes("av-ux-4501-panel"));
  });
});
