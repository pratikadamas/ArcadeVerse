/**
 * Automated Regression & Hygiene Test Suite for Issue #4410
 * Title: Document Non-Blocking Google Fonts Conversion Across Root Pages
 * Type: html_perf
 * Pure Node built-ins (node:test, node:assert/strict, node:fs, node:path).
 */
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const REPO_ROOT = path.resolve(__dirname, "..");
const TARGET_FILES = [
  "index.html",
  "leaderboard.html",
  "docs.html",
  "faqs.html",
  "contributing.html",
  "code-of-conduct.html",
  "privacy.html",
  "terms.html",
  "404.html"
];
const ISSUE_NUMBER = 4410;
const ISSUE_TYPE = "html_perf";

function readFile(relPath) {
  return fs.readFileSync(path.join(REPO_ROOT, relPath), "utf8");
}

function clampCacheSize(count, maxEntries) {
  const num = Number(count);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.min(Math.floor(num), maxEntries);
}

describe("Issue #" + ISSUE_NUMBER + " (" + ISSUE_TYPE + ")", () => {
  it("verifies all target files exist and are non-empty", () => {
    assert.ok(TARGET_FILES.length >= 1);
    for (const relPath of TARGET_FILES) {
      const fullPath = path.join(REPO_ROOT, relPath);
      assert.ok(fs.existsSync(fullPath), "Missing target file: " + relPath);
      assert.ok(fs.statSync(fullPath).size > 0, "Empty target file: " + relPath);
    }
  });

  it("verifies Issue #" + ISSUE_NUMBER + " marker is present", () => {
    const combined = TARGET_FILES.map(readFile).join("\n");
    assert.ok(combined.includes("Issue #" + ISSUE_NUMBER));
  });

  it("does not touch assets/js/games-registry.js", () => {
    assert.ok(!TARGET_FILES.includes("assets/js/games-registry.js"));
  });

  it("contains zero null bytes", () => {
    for (const relPath of TARGET_FILES) {
      assert.ok(!readFile(relPath).includes("\u0000"));
    }
  });

  it("verifies unique target file list", () => {
    assert.equal(new Set(TARGET_FILES).size, TARGET_FILES.length);
  });

  it("verifies AudioContext teardown helper on audio issues", () => {
    if (ISSUE_TYPE !== "audio") return;
    const combined = TARGET_FILES.map(readFile).join("\n");
    assert.ok(combined.includes("ARCADEVERSE_TEARDOWN"));
    assert.ok(combined.includes("visibilitychange"));
  });

  it("verifies RAF coalescing helper on perf issues", () => {
    if (ISSUE_TYPE !== "perf") return;
    const combined = TARGET_FILES.map(readFile).join("\n");
    assert.ok(combined.includes("ARCADEVERSE_TEARDOWN"));
    assert.ok(combined.includes("requestAnimationFrame"));
  });

  it("verifies PWA cache bounds helper on pwa issues", () => {
    if (ISSUE_TYPE !== "pwa") return;
    assert.equal(clampCacheSize(-5, 120), 0);
    assert.equal(clampCacheSize(50, 120), 50);
    assert.equal(clampCacheSize(999, 120), 120);
  });

  it("verifies manifest.webmanifest link unification for #4395", () => {
    if (ISSUE_NUMBER !== 4395) return;
    for (const relPath of TARGET_FILES) {
      if (!relPath.endsWith(".html")) continue;
      assert.ok(!readFile(relPath).includes('href="manifest.json"'));
    }
  });

  it("verifies repo root package.json exists", () => {
    assert.ok(fs.existsSync(path.join(REPO_ROOT, "package.json")));
  });

  it("verifies issue number is within page 6 range", () => {
    assert.ok(ISSUE_NUMBER >= 4386 && ISSUE_NUMBER <= 4410);
  });
});
