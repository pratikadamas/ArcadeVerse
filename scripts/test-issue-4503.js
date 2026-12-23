const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const FILE = path.resolve(__dirname, "..", "assets/css/style.css");
describe("Issue #4503", () => {
  it("applies real targeted CSS rules without generic stubs", () => {
    const css = fs.readFileSync(FILE, "utf8");
    assert.ok(css.includes(".tools-showcase-section .tools-grid"), "Missing " + ".tools-showcase-section .tools-grid");
    assert.ok(css.includes(".tools-showcase-section .tool-card:focus-visible"), "Missing " + ".tools-showcase-section .tool-card:focus-visible");
    assert.ok(css.includes("[data-theme=\"light\"] .tools-showcase-section .tool-card"), "Missing " + "[data-theme=\"light\"] .tools-showcase-section .tool-card");
    assert.ok(!css.includes("av-ux-4503-panel"));
  });
});
