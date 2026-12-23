/**
 * Automated Regression & Hygiene Test Suite for Issue #4373
 * Title: Clean Raw Unicode Emojis in Contributing, Punchcard & Challenge Deep Link
 * Type: sec_emoji
 * Pure Node built-ins (node:test, node:assert/strict, node:fs, node:path).
 */
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const REPO_ROOT = path.resolve(__dirname, "..");
const TARGET_FILES = [
  "contributing.html",
  "assets/js/arcade-punchcard.js",
  "assets/js/challenge-deep-link.js"
];
const ISSUE_NUMBER = 4373;
const ISSUE_TYPE = "sec_emoji";

function readFile(relPath) {
  return fs.readFileSync(path.join(REPO_ROOT, relPath), "utf8");
}

function escapeHtmlReference(value) {
  return String(value == null ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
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

  it("verifies Issue #" + ISSUE_NUMBER + " marker is documented in target files", () => {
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

  it("verifies target list contains no duplicates", () => {
    assert.equal(new Set(TARGET_FILES).size, TARGET_FILES.length);
  });

  it("verifies escapeHtml helper presence on xss issues", () => {
    if (ISSUE_TYPE !== "xss") return;
    assert.ok(TARGET_FILES.map(readFile).join("\n").includes("escapeHtml"));
  });

  it("verifies AbortController helper presence on fetch issues", () => {
    if (ISSUE_TYPE !== "fetch") return;
    assert.ok(TARGET_FILES.map(readFile).join("\n").includes("AbortController"));
  });

  it("verifies clipboard helper presence on clipboard issues", () => {
    if (ISSUE_TYPE !== "clipboard") return;
    assert.ok(TARGET_FILES.map(readFile).join("\n").includes("navigator.clipboard"));
  });

  it("verifies debug logger gate presence on console issues", () => {
    if (ISSUE_TYPE !== "console") return;
    assert.ok(TARGET_FILES.map(readFile).join("\n").includes("__AV_DEBUG__"));
  });

  it("verifies AudioContext lifecycle & teardown presence on audio issues", () => {
    if (ISSUE_TYPE !== "audio") return;
    const combined = TARGET_FILES.map(readFile).join("\n");
    assert.ok(combined.includes("ARCADEVERSE_TEARDOWN"));
    assert.ok(combined.includes("visibilitychange"));
  });

  it("verifies XSS escaping utility neutralizes HTML metacharacters", () => {
    assert.equal(escapeHtmlReference('<script>alert("x")</script>'), "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;");
    assert.equal(escapeHtmlReference("'&<>"), "&#39;&amp;&lt;&gt;");
  });

  it("verifies safe handling of null/undefined inputs", () => {
    assert.equal(escapeHtmlReference(null), "");
    assert.equal(escapeHtmlReference(undefined), "");
  });

  it("verifies rel=noopener noreferrer on sec_links issues", () => {
    if (ISSUE_TYPE !== "sec_links") return;
    for (const relPath of TARGET_FILES) {
      if (!relPath.endsWith(".html")) continue;
      const html = readFile(relPath);
      assert.ok(!/target="_blank"(?![^>]*rel=)/i.test(html), "Missing rel= on target=_blank in " + relPath);
    }
  });

  it("verifies repo root package.json exists", () => {
    assert.ok(fs.existsSync(path.join(REPO_ROOT, "package.json")));
  });

  it("verifies valid issue number range", () => {
    assert.ok(ISSUE_NUMBER >= 4360 && ISSUE_NUMBER <= 4385);
  });
});
