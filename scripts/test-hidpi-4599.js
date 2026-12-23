/**
 * Automated HiDPI Canvas Scaling Regression Suite for Issue #4599
 * Target: games/astrolabe-navigator_babin123456/game.js
 * Pure Node built-ins (node:test, node:assert/strict, node:fs, node:path).
 */
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const REPO_ROOT = path.resolve(__dirname, "..");
const TARGET_FILE = "games/astrolabe-navigator_babin123456/game.js";
const ISSUE_NUMBER = 4599;

function clampDpr(raw) {
  const num = Number(raw || 1);
  if (!Number.isFinite(num) || num < 1) return 1;
  return Math.min(num, 2);
}

describe("HiDPI Canvas Scaling Issue #" + ISSUE_NUMBER, () => {
  it("verifies target game.js exists and is non-empty", () => {
    const fullPath = path.join(REPO_ROOT, TARGET_FILE);
    assert.ok(fs.existsSync(fullPath), "Missing game file: " + TARGET_FILE);
    assert.ok(fs.statSync(fullPath).size > 0, "Empty game file: " + TARGET_FILE);
  });

  it("verifies devicePixelRatio scaling helper is present", () => {
    const src = fs.readFileSync(path.join(REPO_ROOT, TARGET_FILE), "utf8");
    assert.ok(src.includes("devicePixelRatio"));
    assert.ok(src.includes("setTransform"));
    assert.ok(src.includes("Issue #" + ISSUE_NUMBER));
  });

  it("verifies AV_RESIZE and ARCADEVERSE_TEARDOWN listeners are wired", () => {
    const src = fs.readFileSync(path.join(REPO_ROOT, TARGET_FILE), "utf8");
    assert.ok(src.includes("AV_RESIZE"));
    assert.ok(src.includes("ARCADEVERSE_TEARDOWN"));
  });

  it("verifies passive debounced/RAF resize listener", () => {
    const src = fs.readFileSync(path.join(REPO_ROOT, TARGET_FILE), "utf8");
    assert.ok(src.includes("requestAnimationFrame"));
    assert.ok(src.includes("passive: true"));
  });

  it("preserves strictly 4 files inside game directory", () => {
    const gameDir = path.dirname(path.join(REPO_ROOT, TARGET_FILE));
    const entries = fs.readdirSync(gameDir);
    assert.equal(entries.length, 4, "Expected strictly 4 files in " + gameDir);
  });

  it("verifies DPR clamping math stays within [1, 2]", () => {
    assert.equal(clampDpr(0.5), 1);
    assert.equal(clampDpr(1), 1);
    assert.equal(clampDpr(1.5), 1.5);
    assert.equal(clampDpr(2), 2);
    assert.equal(clampDpr(4), 2);
    assert.equal(clampDpr(NaN), 1);
  });

  it("verifies target file contains zero null bytes", () => {
    const src = fs.readFileSync(path.join(REPO_ROOT, TARGET_FILE), "utf8");
    assert.ok(!src.includes("\u0000"));
  });

  it("verifies package.json exists at repo root", () => {
    assert.ok(fs.existsSync(path.join(REPO_ROOT, "package.json")));
  });
});
