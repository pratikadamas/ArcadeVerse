/**
 * Regression test suite for Issue #4411 (PR #4871)
 * Verifies all 9 root HTML pages pin unpkg.com/lucide to 0.469.0 and defer execution.
 */
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const REPO_ROOT = path.resolve(__dirname, "..");
const ROOT_HTML_FILES = [
  "404.html",
  "code-of-conduct.html",
  "contributing.html",
  "docs.html",
  "faqs.html",
  "index.html",
  "leaderboard.html",
  "privacy.html",
  "terms.html",
];

const PINNED_TAG = '<script src="https://unpkg.com/lucide@0.469.0/dist/umd/lucide.min.js" defer></script>';

describe("Issue #4411 (pin & defer Lucide CDN script)", () => {
  it("removes all unpinned lucide@latest script tags", () => {
    for (const relPath of ROOT_HTML_FILES) {
      const html = fs.readFileSync(path.join(REPO_ROOT, relPath), "utf8");
      assert.ok(!html.includes("unpkg.com/lucide@latest"), "Unpinned lucide@latest found in " + relPath);
    }
  });

  it("pins and defers Lucide 0.469.0 on all 9 root HTML pages", () => {
    for (const relPath of ROOT_HTML_FILES) {
      const html = fs.readFileSync(path.join(REPO_ROOT, relPath), "utf8");
      assert.ok(html.includes(PINNED_TAG), "Missing pinned deferred Lucide tag in " + relPath);
    }
  });
});
