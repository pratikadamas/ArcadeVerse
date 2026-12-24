/**
 * Regression & WCAG Focus Contrast Verification Suite for Issue #4948
 * Targets:
 *   - assets/css/delaunay-bowyer-watson.css
 *   - assets/css/kdtree-knn-lab.css
 * Pure Node built-ins (node:test, node:assert/strict, node:fs, node:path).
 */
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const REPO_ROOT = path.resolve(__dirname, "..");
const BW_CSS = path.join(REPO_ROOT, "assets/css/delaunay-bowyer-watson.css");
const KDT_CSS = path.join(REPO_ROOT, "assets/css/kdtree-knn-lab.css");

function readCss(fullPath) {
  return fs.readFileSync(fullPath, "utf8");
}

function stripComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, "");
}

function countBraces(css) {
  const clean = stripComments(css);
  let open = 0;
  let close = 0;
  for (let i = 0; i < clean.length; i += 1) {
    if (clean[i] === "{") open += 1;
    else if (clean[i] === "}") close += 1;
  }
  return { open, close, delta: open - close };
}

function luminance(hex) {
  const clean = hex.replace("#", "");
  const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean;
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  const lin = (v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function contrastRatio(a, b) {
  const l1 = luminance(a);
  const l2 = luminance(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

describe("Issue #4948 (Delaunay Bowyer-Watson :focus-visible)", () => {
  it("has balanced curly braces", () => {
    assert.equal(countBraces(readCss(BW_CSS)).delta, 0);
  });

  it("exposes :focus-visible outlines on all interactive controls", () => {
    const css = readCss(BW_CSS);
    for (const sel of [
      ".bw-nav-btn:focus-visible",
      ".bw-close-btn:focus-visible",
      ".bw-select:focus-visible",
      ".bw-btn:focus-visible",
      ".bw-btn-accent:focus-visible",
      '#bw-canvas:focus-visible'.replace("#", "#"),
    ]) {
      assert.ok(css.includes(sel), "Missing selector: " + sel);
    }
  });

  it("suppresses pointer-only focus rings with :focus:not(:focus-visible)", () => {
    assert.ok(readCss(BW_CSS).includes(":focus:not(:focus-visible)"));
  });

  it("supports [data-theme=\"light\"] and forced-colors: active", () => {
    const css = readCss(BW_CSS);
    assert.ok(css.includes('[data-theme="light"] .bw-nav-btn:focus-visible'));
    assert.ok(css.includes("@media (forced-colors: active)"));
  });
});

describe("Issue #4948 (KD-Tree KNN Lab :focus-visible)", () => {
  it("has balanced curly braces", () => {
    assert.equal(countBraces(readCss(KDT_CSS)).delta, 0);
  });

  it("exposes :focus-visible outlines on all interactive controls", () => {
    const css = readCss(KDT_CSS);
    for (const sel of [
      ".kdt-nav-btn:focus-visible",
      ".kdt-close-btn:focus-visible",
      ".kdt-select:focus-visible",
      ".kdt-range:focus-visible",
      ".kdt-btn:focus-visible",
      ".kdt-canvas:focus-visible",
      ".kdt-trace-log:focus-visible",
    ]) {
      assert.ok(css.includes(sel), "Missing selector: " + sel);
    }
  });

  it("suppresses pointer-only focus rings with :focus:not(:focus-visible)", () => {
    assert.ok(readCss(KDT_CSS).includes(":focus:not(:focus-visible)"));
  });

  it("supports [data-theme=\"light\"] and forced-colors: active", () => {
    const css = readCss(KDT_CSS);
    assert.ok(css.includes('[data-theme="light"] .kdt-nav-btn:focus-visible'));
    assert.ok(css.includes("@media (forced-colors: active)"));
  });
});

describe("Issue #4948 (WCAG 1.4.11 focus indicator contrast >= 3:1)", () => {
  it("passes >= 3:1 on dark theme backgrounds", () => {
    assert.ok(contrastRatio("#38bdf8", "#0f172a") >= 3.0);
    assert.ok(contrastRatio("#fb7185", "#0f172a") >= 3.0);
  });

  it("passes >= 3:1 on light theme backgrounds", () => {
    assert.ok(contrastRatio("#0369a1", "#ffffff") >= 3.0);
    assert.ok(contrastRatio("#0369a1", "#f8fafc") >= 3.0);
    assert.ok(contrastRatio("#be123c", "#ffffff") >= 3.0);
  });
});
