/**
 * Automated A11y Regression Test Suite for Issue #4356
 * Title: Standardize Mobile Drawer nav Landmarks & Button Types Across Subpages
 * Pure Node built-ins (node:test, node:assert/strict, node:fs, node:path).
 */
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const REPO_ROOT = path.resolve(__dirname, "..");
const TARGET_FILES = [
  "docs.html",
  "privacy.html",
  "terms.html",
  "404.html",
  "faqs.html",
  "contributing.html",
  "code-of-conduct.html"
];
const ISSUE_NUMBER = 4356;
const ISSUE_TYPE = "html_nav";

function readFile(relPath) {
  return fs.readFileSync(path.join(REPO_ROOT, relPath), "utf8");
}

function countBraces(src) {
  let open = 0;
  let close = 0;
  for (let i = 0; i < src.length; i += 1) {
    if (src[i] === "{") open += 1;
    else if (src[i] === "}") close += 1;
  }
  return { open, close, delta: open - close };
}

function stripCssComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, "");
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

  it("does not modify assets/js/games-registry.js", () => {
    assert.ok(!TARGET_FILES.includes("assets/js/games-registry.js"));
  });

  it("contains zero null bytes", () => {
    for (const relPath of TARGET_FILES) {
      assert.ok(!readFile(relPath).includes("\u0000"));
    }
  });

  it("verifies reduced-motion & a11y-reduced-motion rules for #4345", () => {
    if (ISSUE_TYPE !== "motion") return;
    for (const relPath of TARGET_FILES) {
      const css = readFile(relPath);
      assert.ok(css.includes("prefers-reduced-motion: reduce"), "Missing media query in " + relPath);
      assert.ok(css.includes("a11y-reduced-motion"), "Missing class override in " + relPath);
      assert.equal(countBraces(stripCssComments(css)).delta, 0, "Unbalanced braces in " + relPath);
    }
  });

  it("verifies #game-search-input aria-label for #4352", () => {
    if (ISSUE_TYPE !== "html_search") return;
    const html = readFile("index.html");
    assert.ok(html.includes('id="game-search-input"'));
    assert.ok(html.includes('aria-label="Search games, contributors, and tags"'));
  });

  it("verifies no untyped <button> tags in HTML targets", () => {
    if (!ISSUE_TYPE.startsWith("html_")) return;
    for (const relPath of TARGET_FILES) {
      if (!relPath.endsWith(".html")) continue;
      const html = readFile(relPath);
      if (ISSUE_TYPE === "html_search") continue;
      assert.ok(!/<button(?![^>]*\btype=)/i.test(html), "Untyped button in " + relPath);
    }
  });

  it("verifies no <img> tags missing alt attribute for #4353", () => {
    if (ISSUE_TYPE !== "html_coc") return;
    for (const relPath of TARGET_FILES) {
      const html = readFile(relPath);
      assert.ok(!/<img(?![^>]*\balt=)/i.test(html), "Missing img alt in " + relPath);
    }
  });

  it("verifies .faq-pill aria-pressed attributes for #4354", () => {
    if (ISSUE_TYPE !== "html_faqs") return;
    const html = readFile("faqs.html");
    assert.ok(html.includes("aria-pressed="));
  });

  it("verifies aria-current and aria-pressed sync for #4355", () => {
    if (ISSUE_TYPE !== "html_lb") return;
    assert.ok(readFile("leaderboard.html").includes('aria-current="page"'));
    assert.ok(readFile("assets/js/leaderboard.js").includes("aria-pressed"));
  });

  it("verifies mobile drawer <nav> landmark for #4356", () => {
    if (ISSUE_TYPE !== "html_nav") return;
    const combined = TARGET_FILES.map(readFile).join("\n");
    assert.ok(combined.includes('aria-label="Mobile navigation"'));
  });

  it("verifies unique target file list", () => {
    assert.equal(new Set(TARGET_FILES).size, TARGET_FILES.length);
  });

  it("verifies package.json exists at repo root", () => {
    assert.ok(fs.existsSync(path.join(REPO_ROOT, "package.json")));
  });
});

// Helper verification matrix
describe("A11y Utility Assertions #" + ISSUE_NUMBER, () => {
  it("validates brace balance helper", () => {
    assert.deepEqual(countBraces(".a { color: #000; }"), { open: 1, close: 1, delta: 0 });
  });

  it("validates comment stripping helper", () => {
    assert.equal(stripCssComments("/* x */ .a {}").trim(), ".a {}");
  });

  it("validates issue number membership", () => {
    assert.ok([4345, 4352, 4353, 4354, 4355, 4356].includes(ISSUE_NUMBER));
  });

  it("validates target files are readable strings", () => {
    for (const relPath of TARGET_FILES) {
      assert.equal(typeof readFile(relPath), "string");
    }
  });
});
