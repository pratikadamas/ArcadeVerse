/**
 * Automated A11y Regression Test Suite for Issue #4352
 * Scope: Explicit <label for="game-search-input"> & aria-label in index.html
 * Pure Node built-ins (node:test, node:assert/strict, node:fs, node:path).
 */
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const REPO_ROOT = path.resolve(__dirname, "..");
const INDEX_PATH = path.join(REPO_ROOT, "index.html");

function readIndex() {
  return fs.readFileSync(INDEX_PATH, "utf8");
}

describe("Issue #4352 (#game-search-input accessible label)", () => {
  it("verifies index.html exists and is non-empty", () => {
    assert.ok(fs.existsSync(INDEX_PATH));
    assert.ok(fs.statSync(INDEX_PATH).size > 0);
  });

  it("verifies #game-search-input exists in index.html", () => {
    const html = readIndex();
    assert.ok(html.includes('id="game-search-input"'));
  });

  it("verifies explicit <label for=\"game-search-input\"> exists", () => {
    const html = readIndex();
    assert.ok(html.includes('<label for="game-search-input" class="sr-only">'));
  });

  it("verifies explicit aria-label on #game-search-input", () => {
    const html = readIndex();
    assert.ok(html.includes('aria-label="Search games, contributors, and tags"'));
  });

  it("preserves autocomplete=off and search clear button", () => {
    const html = readIndex();
    assert.ok(html.includes('autocomplete="off"'));
    assert.ok(html.includes('id="search-clear-btn"'));
  });

  it("contains zero null bytes", () => {
    assert.ok(!readIndex().includes("\u0000"));
  });
});
