/**
 * Regression test suite for Issue #4500 (PR #4888)
 * Verifies real responsive modal topbar and theater spotlight rules.
 */
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");
const MODAL_CSS = path.join(ROOT, "assets/css/modal-fullscreen.css");
const THEATER_CSS = path.join(ROOT, "assets/css/theater-mode.css");

function countBraces(css) {
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, "");
  let o = 0;
  let c = 0;
  for (const ch of clean) {
    if (ch === "{") o += 1;
    else if (ch === "}") c += 1;
  }
  return o - c;
}

describe("Issue #4500 (modal topbar & theater mode polish)", () => {
  it("prevents topbar wrapping and handles narrow viewports in modal-fullscreen.css", () => {
    const css = fs.readFileSync(MODAL_CSS, "utf8");
    assert.ok(css.includes(".game-modal-header"));
    assert.ok(css.includes("flex-wrap: nowrap"));
    assert.ok(css.includes("text-overflow: ellipsis"));
    assert.ok(css.includes("overflow-x: auto"));
    assert.ok(!css.includes("av-ux-4500-panel"));
    assert.equal(countBraces(css), 0);
  });

  it("adapts .theater-spotlight on mobile and improves light-theme button contrast", () => {
    const css = fs.readFileSync(THEATER_CSS, "utf8");
    assert.ok(css.includes("width: 92vw"));
    assert.ok(css.includes('[data-theme="light"] .theater-mode-btn.theater-active'));
    assert.ok(!css.includes("av-ux-4500-panel"));
    assert.equal(countBraces(css), 0);
  });
});
