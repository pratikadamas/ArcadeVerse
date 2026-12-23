/**
 * Automated Regression Test Suite for Issue #4527
 * Scope: Unified ArcadeVerse top bar & theme sync in assets/labs/*.html
 * Pure Node built-ins (node:test, node:assert/strict, node:fs, node:path).
 */
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const REPO_ROOT = path.resolve(__dirname, "..");
const LAB_FILES = [
  "assets/labs/lensing.html",
  "assets/labs/morse.html",
  "assets/labs/pe-coff-inspector.html",
];

function readLab(relPath) {
  return fs.readFileSync(path.join(REPO_ROOT, relPath), "utf8");
}

describe("Issue #4527 (standalone labs unified top bar & theme sync)", () => {
  it("verifies all 3 lab HTML files exist and are non-empty", () => {
    for (const relPath of LAB_FILES) {
      const fullPath = path.join(REPO_ROOT, relPath);
      assert.ok(fs.existsSync(fullPath), "Missing lab file: " + relPath);
      assert.ok(fs.statSync(fullPath).size > 0, "Empty lab file: " + relPath);
    }
  });

  it("verifies Back to ArcadeVerse link points to ../../index.html", () => {
    for (const relPath of LAB_FILES) {
      const html = readLab(relPath);
      assert.ok(html.includes('href="../../index.html"'), "Missing hub link in " + relPath);
      assert.ok(html.includes("Back to ArcadeVerse"), "Missing label in " + relPath);
    }
  });

  it("verifies arcadeverse_theme localStorage sync exists in each lab", () => {
    for (const relPath of LAB_FILES) {
      const html = readLab(relPath);
      assert.ok(html.includes('localStorage.getItem("arcadeverse_theme")'), "Missing theme sync in " + relPath);
      assert.ok(html.includes('setAttribute("data-theme", theme)'), "Missing data-theme apply in " + relPath);
    }
  });

  it("verifies zero external CDN scripts introduced in topbar", () => {
    for (const relPath of LAB_FILES) {
      const html = readLab(relPath);
      assert.ok(!/cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com/i.test(html), "CDN found in " + relPath);
    }
  });

  it("verifies light-theme CSS overrides for topbar", () => {
    for (const relPath of LAB_FILES) {
      assert.ok(readLab(relPath).includes('[data-theme="light"] .av-lab-topbar'));
    }
  });
});
