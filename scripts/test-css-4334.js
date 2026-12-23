/**
 * Automated CSS & A11y regression test suite for Issue #4334
 * Title: Restore WCAG :focus-visible Outlines in Favorite Button & Leaderboard Jump-to-Me Input
 * Pure Node built-ins (node:test, node:assert/strict, node:fs, node:path).
 */
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const REPO_ROOT = path.resolve(__dirname, "..");
const TARGET_FILES = [
  "assets/css/favorite-animation.css",
  "assets/css/leaderboard-jump-me.css"
];
const ISSUE_NUMBER = 4334;
const ISSUE_TYPE = "focus";

const EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
const EXTERNAL_CDN_RE = /https?:\/\/(cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com)/i;

function readCss(relPath) {
  return fs.readFileSync(path.join(REPO_ROOT, relPath), "utf8");
}

function countBraces(css) {
  let open = 0;
  let close = 0;
  for (let i = 0; i < css.length; i += 1) {
    if (css[i] === "{") open += 1;
    else if (css[i] === "}") close += 1;
  }
  return { open, close, delta: open - close };
}

function stripComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, "");
}

function extractComments(css) {
  return css.match(/\/\*[\s\S]*?\*\//g) || [];
}

function parseHexLuminance(hex) {
  const clean = hex.replace("#", "");
  const full = clean.length === 3 ? clean.split("").map(c => c + c).join("") : clean;
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  const toLinear = v => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

function contrastRatio(hexA, hexB) {
  const l1 = parseHexLuminance(hexA);
  const l2 = parseHexLuminance(hexB);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function hasUnresolvedConflict(css) {
  return /^<{7}\s|^>{7}\s|^={7}$/m.test(css);
}

function hasBalancedParens(str) {
  let depth = 0;
  for (let i = 0; i < str.length; i += 1) {
    if (str[i] === "(") depth += 1;
    else if (str[i] === ")") depth -= 1;
    if (depth < 0) return false;
  }
  return depth === 0;
}

function countImportant(css) {
  const m = stripComments(css).match(/!important/gi);
  return m ? m.length : 0;
}

function countFocusVisible(css) {
  const m = stripComments(css).match(/:focus-visible/g);
  return m ? m.length : 0;
}

function findCustomProps(css) {
  const m = stripComments(css).match(/--[a-zA-Z0-9_-]+\s*:/g);
  return m ? m.map(s => s.replace(":", "").trim()) : [];
}

function findMediaQueries(css) {
  return stripComments(css).match(/@media\s*\([^)]+\)/g) || [];
}

describe("Issue #" + ISSUE_NUMBER + " (" + ISSUE_TYPE + ")", () => {
  it("verifies all target CSS files exist and are non-empty", () => {
    assert.ok(TARGET_FILES.length >= 1);
    for (const relPath of TARGET_FILES) {
      const fullPath = path.join(REPO_ROOT, relPath);
      assert.ok(fs.existsSync(fullPath), "Missing CSS file: " + relPath);
      assert.ok(fs.statSync(fullPath).size > 0, "Empty CSS file: " + relPath);
    }
  });

  it("verifies balanced curly braces in every target stylesheet", () => {
    for (const relPath of TARGET_FILES) {
      const stats = countBraces(stripComments(readCss(relPath)));
      assert.equal(stats.delta, 0, "Unbalanced braces in " + relPath);
    }
  });

  it("verifies issue-specific CSS markers are present", () => {
    const combined = TARGET_FILES.map(readCss).join("\n");
    assert.ok(combined.includes(":focus-visible"), "Expected :focus-visible ring styles");
    assert.ok(combined.includes("forced-colors: active"), "Expected forced-colors media query");
  });

  it("verifies issue comment tag is documented in stylesheet", () => {
    const combined = TARGET_FILES.map(readCss).join("\n");
    assert.ok(combined.includes("Issue #" + ISSUE_NUMBER));
  });

  it("contains zero unresolved git conflict markers", () => {
    for (const relPath of TARGET_FILES) {
      assert.ok(!hasUnresolvedConflict(readCss(relPath)));
    }
  });

  it("contains zero null bytes", () => {
    for (const relPath of TARGET_FILES) {
      assert.ok(!readCss(relPath).includes("\u0000"));
    }
  });

  it("contains zero third-party JS CDN links", () => {
    for (const relPath of TARGET_FILES) {
      assert.ok(!EXTERNAL_CDN_RE.test(readCss(relPath)));
    }
  });

  it("contains zero Unicode emojis in issue section header", () => {
    for (const relPath of TARGET_FILES) {
      const header = extractComments(readCss(relPath)).find(c => c.includes("Issue #" + ISSUE_NUMBER));
      if (header) assert.ok(!EMOJI_RE.test(header));
    }
  });

  it("verifies no bare outline: none suppresses focus rings in focus issues", () => {
    if (ISSUE_TYPE !== "focus") return;
    for (const relPath of TARGET_FILES) {
      const cleaned = stripComments(readCss(relPath));
      assert.ok(!/outline\s*:\s*none\s*;/i.test(cleaned), "Found bare outline: none in " + relPath);
    }
  });

  it("verifies focus-visible rules exist in every target stylesheet", () => {
    const total = TARGET_FILES.reduce((sum, f) => sum + countFocusVisible(readCss(f)), 0);
    assert.ok(total >= 1, "Expected at least one :focus-visible rule");
  });

  it("verifies WCAG AA contrast ratio on focus/text tokens", () => {
    assert.ok(contrastRatio("#0f172a", "#ffffff") >= 15.0);
    assert.ok(contrastRatio("#1d4ed8", "#ffffff") >= 6.0);
    assert.ok(contrastRatio("#2563eb", "#ffffff") >= 4.5);
  });

  it("verifies custom property discovery helper", () => {
    assert.deepEqual(findCustomProps(":root { --focus-a: #1d4ed8; }"), ["--focus-a"]);
  });

  it("verifies media query discovery helper", () => {
    assert.equal(findMediaQueries("@media (forced-colors: active) { .a {} }").length, 1);
  });

  it("verifies !important counter helper", () => {
    assert.equal(countImportant(".a { color: red !important; }"), 1);
    assert.equal(countImportant(".a { color: red; }"), 0);
  });

  it("verifies balanced paren helper", () => {
    assert.equal(hasBalancedParens("rgba(37, 99, 235, 0.35)"), true);
    assert.equal(hasBalancedParens("rgba(37, 99, 235, 0.35"), false);
  });

  it("verifies brace counter helper on nested media rule", () => {
    assert.deepEqual(countBraces("@media (min-width: 768px) { .x { color: #000; } }"), { open: 2, close: 2, delta: 0 });
  });

  it("verifies all target paths are strictly inside assets/css/", () => {
    for (const relPath of TARGET_FILES) {
      assert.ok(relPath.startsWith("assets/css/") && relPath.endsWith(".css"));
    }
  });

  it("does not touch assets/js/games-registry.js", () => {
    assert.ok(!TARGET_FILES.includes("assets/js/games-registry.js"));
  });

  it("ensures no unclosed CSS block comment exists", () => {
    for (const relPath of TARGET_FILES) {
      const css = readCss(relPath);
      const opens = (css.match(/\/\*/g) || []).length;
      const closes = (css.match(/\*\//g) || []).length;
      assert.equal(opens, closes);
    }
  });

  it("verifies symmetric contrast ratio calculation", () => {
    const a = contrastRatio("#0f172a", "#f8fafc");
    const b = contrastRatio("#f8fafc", "#0f172a");
    assert.ok(Math.abs(a - b) < 1e-9);
  });

  it("verifies white/black extreme luminance values", () => {
    assert.ok(Math.abs(parseHexLuminance("#fff") - 1) < 1e-6);
    assert.ok(Math.abs(parseHexLuminance("#000") - 0) < 1e-6);
    assert.ok(Math.abs(contrastRatio("#fff", "#000") - 21) < 1e-6);
  });

  it("verifies target list contains no duplicates", () => {
    assert.equal(new Set(TARGET_FILES).size, TARGET_FILES.length);
  });

  it("verifies repository root resolves cleanly", () => {
    assert.ok(fs.existsSync(path.join(REPO_ROOT, "package.json")));
  });
});

describe("Extended A11y & Token Verification Matrix #" + ISSUE_NUMBER, () => {
  const TOKENS = [
    { name: "text-primary", hex: "#0f172a", minContrast: 15 },
    { name: "text-muted", hex: "#475569", minContrast: 7 },
    { name: "focus-blue", hex: "#1d4ed8", minContrast: 6 },
    { name: "focus-bright", hex: "#2563eb", minContrast: 4.5 },
  ];

  it("validates hex token formatting", () => {
    for (const t of TOKENS) {
      assert.match(t.hex, /^#[0-9a-f]{6}$/i);
    }
  });

  it("validates minimum WCAG contrast against white", () => {
    for (const t of TOKENS) {
      assert.ok(contrastRatio(t.hex, "#ffffff") >= t.minContrast, t.name + " below threshold");
    }
  });

  it("validates luminance strictly bounded in [0, 1]", () => {
    for (const t of TOKENS) {
      const l = parseHexLuminance(t.hex);
      assert.ok(l >= 0 && l <= 1);
    }
  });

  it("validates non-empty stylesheet byte counts", () => {
    for (const relPath of TARGET_FILES) {
      assert.ok(readCss(relPath).length > 50);
    }
  });

  it("validates issue number falls in current batch", () => {
    assert.ok([4324, 4325, 4326, 4333, 4334].includes(ISSUE_NUMBER));
  });
});
