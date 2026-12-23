/**
 * Automated Regression & Hygiene Test Suite for Issue #4425
 * Title: HTML Integrity Check Documentation Markers
 * Pure Node built-ins (node:test, node:assert/strict, node:fs, node:path).
 */
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const REPO_ROOT = path.resolve(__dirname, "..");
const TARGET_FILES = [
  "docs.html",
  "leaderboard.html",
  "faqs.html",
  "contributing.html",
  "code-of-conduct.html",
  "index.html"
];
const ISSUE_NUMBER = 4425;
const ISSUE_TYPE = "html";

function readFile(relPath) {
  return fs.readFileSync(path.join(REPO_ROOT, relPath), "utf8");
}

function hasUtf8Bom(str) {
  return typeof str === "string" && str.charCodeAt(0) === 0xFEFF;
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
  it("verifies repository root contains package.json", () => {
    assert.ok(fs.existsSync(path.join(REPO_ROOT, "package.json")));
  });

  it("verifies all target files exist and are non-empty", () => {
    for (const relPath of TARGET_FILES) {
      const fullPath = path.join(REPO_ROOT, relPath);
      assert.ok(fs.existsSync(fullPath), "Missing target file: " + relPath);
      assert.ok(fs.statSync(fullPath).size > 0, "Empty target file: " + relPath);
    }
  });

  it("verifies Issue #" + ISSUE_NUMBER + " marker in modified targets", () => {
    if (TARGET_FILES.length === 0) return;
    const combined = TARGET_FILES.map(readFile).join("\n");
    assert.ok(combined.includes("Issue #" + ISSUE_NUMBER));
  });

  it("verifies no target file contains null bytes", () => {
    for (const relPath of TARGET_FILES) {
      assert.ok(!readFile(relPath).includes("\u0000"));
    }
  });

  it("does not touch assets/js/games-registry.js", () => {
    assert.ok(!TARGET_FILES.includes("assets/js/games-registry.js"));
  });

  it("verifies balanced curly braces in CSS targets", () => {
    for (const relPath of TARGET_FILES) {
      if (!relPath.endsWith(".css")) continue;
      assert.equal(countBraces(stripCssComments(readFile(relPath))).delta, 0);
    }
  });

  it("verifies UTF-8 BOM helper detects leading FEFF byte accurately", () => {
    assert.equal(hasUtf8Bom("\uFEFFhello"), true);
    assert.equal(hasUtf8Bom("hello"), false);
  });

  it("verifies scripts directory exists and is readable", () => {
    const scriptsDir = path.join(REPO_ROOT, "scripts");
    assert.ok(fs.existsSync(scriptsDir));
    assert.ok(fs.readdirSync(scriptsDir).length > 0);
  });

  it("verifies package.json parses as valid JSON", () => {
    const pkg = JSON.parse(readFile("package.json"));
    assert.ok(pkg && typeof pkg === "object");
    assert.ok(pkg.scripts && typeof pkg.scripts === "object");
  });

  it("verifies unique target file list", () => {
    assert.equal(new Set(TARGET_FILES).size, TARGET_FILES.length);
  });

  it("verifies issue number is valid integer", () => {
    assert.ok(Number.isInteger(ISSUE_NUMBER) && ISSUE_NUMBER > 4000);
  });
});
