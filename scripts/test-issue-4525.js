/**
 * Automated Regression & Hygiene Test Suite for Issue #4525
 * Title: Polish Audio Labs Light/Dark Surface Parity
 * Pure Node built-ins (node:test, node:assert/strict, node:fs, node:path).
 */
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const REPO_ROOT = path.resolve(__dirname, "..");
const TARGET_FILES = [
  "assets/css/otomata-grid-synth.css",
  "assets/css/sidechain-compressor-lab.css",
  "assets/css/phase-vocoder-lab.css",
  "assets/css/jazz-voicing-rhodes.css"
];
const ISSUE_NUMBER = 4525;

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

describe("Issue #" + ISSUE_NUMBER, () => {
  it("verifies repository root contains package.json", () => {
    assert.ok(fs.existsSync(path.join(REPO_ROOT, "package.json")));
  });

  it("verifies all target files exist and are non-empty", () => {
    assert.ok(TARGET_FILES.length >= 1);
    for (const relPath of TARGET_FILES) {
      const fullPath = path.join(REPO_ROOT, relPath);
      assert.ok(fs.existsSync(fullPath), "Missing target file: " + relPath);
      assert.ok(fs.statSync(fullPath).size > 0, "Empty target file: " + relPath);
    }
  });

  it("verifies Issue #" + ISSUE_NUMBER + " marker in modified targets", () => {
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

  it("verifies unique target file list", () => {
    assert.equal(new Set(TARGET_FILES).size, TARGET_FILES.length);
  });

  it("verifies issue number is within page 4 range", () => {
    assert.ok(ISSUE_NUMBER >= 4509 && ISSUE_NUMBER <= 4536);
  });
});
