/**
 * Automated A11y Regression Test Suite for Issue #4345
 * Scope: Guard @keyframes for prefers-reduced-motion & .a11y-reduced-motion
 * Pure Node built-ins (node:test, node:assert/strict, node:fs, node:path).
 */
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const REPO_ROOT = path.resolve(__dirname, "..");
const TARGET_FILES = [
  "assets/css/leaderboard.css",
  "assets/css/leaderboard-jump-me.css",
  "assets/css/undo-toast-guard.css",
];

function readCss(relPath) {
  return fs.readFileSync(path.join(REPO_ROOT, relPath), "utf8");
}

describe("Issue #4345 (reduced-motion animation guards)", () => {
  it("verifies all 3 target stylesheets exist and are non-empty", () => {
    for (const relPath of TARGET_FILES) {
      const fullPath = path.join(REPO_ROOT, relPath);
      assert.ok(fs.existsSync(fullPath), "Missing CSS file: " + relPath);
      assert.ok(fs.statSync(fullPath).size > 0, "Empty CSS file: " + relPath);
    }
  });

  it("verifies prefers-reduced-motion: reduce exists in each stylesheet", () => {
    for (const relPath of TARGET_FILES) {
      assert.ok(readCss(relPath).includes("prefers-reduced-motion: reduce"), "Missing media query in " + relPath);
    }
  });

  it("verifies :root.a11y-reduced-motion override exists in each stylesheet", () => {
    for (const relPath of TARGET_FILES) {
      assert.ok(readCss(relPath).includes("a11y-reduced-motion"), "Missing class override in " + relPath);
    }
  });

  it("verifies animation: none and transition-duration: 0.01ms rules exist", () => {
    for (const relPath of TARGET_FILES) {
      const css = readCss(relPath);
      assert.ok(css.includes("animation: none !important;"), "Missing animation override in " + relPath);
      assert.ok(css.includes("transition-duration: 0.01ms !important;"), "Missing transition override in " + relPath);
    }
  });

  it("contains zero null bytes", () => {
    for (const relPath of TARGET_FILES) {
      assert.ok(!readCss(relPath).includes("\u0000"));
    }
  });
});
