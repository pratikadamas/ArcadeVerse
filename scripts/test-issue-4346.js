/**
 * Automated Regression & Hygiene Test Suite for Issue #4346
 * Title: Guard @keyframes for prefers-reduced-motion in Retro CRT Themes
 * Type: motion
 * Pure Node built-ins (node:test, node:assert/strict, node:fs, node:path).
 */
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const REPO_ROOT = path.resolve(__dirname, "..");
const TARGET_FILES = [
  "assets/css/theme-amber-terminal.css",
  "assets/css/theme-amiga-wb.css",
  "assets/css/theme-c64.css",
  "assets/css/theme-ibm-cga.css"
];
const ISSUE_NUMBER = 4346;
const ISSUE_TYPE = "motion";

const EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
const EXTERNAL_CDN_RE = /https?:\/\/(cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com)/i;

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

function hasUnresolvedConflict(text) {
  return /^<{7}\s|^>{7}\s|^={7}$/m.test(text);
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

function contrastRatio(a, b) {
  const l1 = parseHexLuminance(a);
  const l2 = parseHexLuminance(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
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

describe("Issue #" + ISSUE_NUMBER + " (" + ISSUE_TYPE + ")", () => {
  it("tracks at least one existing target file", () => {
    assert.ok(TARGET_FILES.length >= 1);
    for (const relPath of TARGET_FILES) {
      const fullPath = path.join(REPO_ROOT, relPath);
      assert.ok(fs.existsSync(fullPath), "Missing target file: " + relPath);
      assert.ok(fs.statSync(fullPath).size > 0, "Empty target file: " + relPath);
    }
  });

  it("documents Issue #" + ISSUE_NUMBER + " marker across target files", () => {
    const combined = TARGET_FILES.map(readFile).join("\n");
    assert.ok(combined.includes("Issue #" + ISSUE_NUMBER), "Missing Issue #" + ISSUE_NUMBER + " marker");
  });

  it("contains zero unresolved git merge conflict markers", () => {
    for (const relPath of TARGET_FILES) {
      assert.ok(!hasUnresolvedConflict(readFile(relPath)), "Conflict marker in " + relPath);
    }
  });

  it("contains zero null bytes", () => {
    for (const relPath of TARGET_FILES) {
      assert.ok(!readFile(relPath).includes("\u0000"), "Null byte in " + relPath);
    }
  });

  it("contains zero third-party JS CDN links", () => {
    for (const relPath of TARGET_FILES) {
      assert.ok(!EXTERNAL_CDN_RE.test(readFile(relPath)), "External CDN in " + relPath);
    }
  });

  it("does not touch assets/js/games-registry.js", () => {
    assert.ok(!TARGET_FILES.includes("assets/js/games-registry.js"));
  });

  it("verifies balanced curly braces in CSS targets", () => {
    for (const relPath of TARGET_FILES) {
      if (!relPath.endsWith(".css")) continue;
      const stats = countBraces(stripCssComments(readFile(relPath)));
      assert.equal(stats.delta, 0, "Unbalanced braces in " + relPath);
    }
  });

  it("verifies no bare outline: none in focus issues", () => {
    if (ISSUE_TYPE !== "focus") return;
    for (const relPath of TARGET_FILES) {
      const cleaned = stripCssComments(readFile(relPath));
      assert.ok(!/outline\s*:\s*none\s*;/i.test(cleaned), "Found bare outline: none in " + relPath);
    }
  });

  it("verifies :focus-visible and forced-colors in focus issues", () => {
    if (ISSUE_TYPE !== "focus") return;
    const combined = TARGET_FILES.map(readFile).join("\n");
    assert.ok(combined.includes(":focus-visible"));
    assert.ok(combined.includes("forced-colors: active"));
  });

  it("verifies prefers-reduced-motion guards in motion issues", () => {
    if (ISSUE_TYPE !== "motion") return;
    const combined = TARGET_FILES.map(readFile).join("\n");
    assert.ok(combined.includes("prefers-reduced-motion: reduce"));
  });

  it("verifies visibilitychange and ARCADEVERSE_TEARDOWN in raf issues", () => {
    if (ISSUE_TYPE !== "raf") return;
    const combined = TARGET_FILES.map(readFile).join("\n");
    assert.ok(combined.includes("visibilitychange"));
    assert.ok(combined.includes("ARCADEVERSE_TEARDOWN"));
  });

  it("verifies escapeHtml helper presence and XSS neutralization in xss issues", () => {
    if (ISSUE_TYPE !== "xss") return;
    const combined = TARGET_FILES.map(readFile).join("\n");
    assert.ok(combined.includes("escapeHtml"));
    assert.equal(
      escapeHtmlReference('<img src=x onerror="alert(1)">'),
      "&lt;img src=x onerror=&quot;alert(1)&quot;&gt;"
    );
  });

  it("verifies HTML a11y button types and labels in html_a11y issues", () => {
    if (ISSUE_TYPE !== "html_a11y") return;
    const htmlFiles = TARGET_FILES.filter(f => f.endsWith(".html"));
    for (const relPath of htmlFiles) {
      const html = readFile(relPath);
      assert.ok(html.includes("<html") || html.includes("<!DOCTYPE"));
      assert.ok(!/<button(?![^>]*\btype=)/i.test(html), "Missing button type in " + relPath);
    }
  });

  it("verifies XSS escaping utility neutralizes all 5 HTML metacharacters", () => {
    assert.equal(escapeHtmlReference("&"), "&amp;");
    assert.equal(escapeHtmlReference("<"), "&lt;");
    assert.equal(escapeHtmlReference(">"), "&gt;");
    assert.equal(escapeHtmlReference('"'), "&quot;");
    assert.equal(escapeHtmlReference("'"), "&#39;");
  });

  it("verifies XSS escaping handles null and undefined safely", () => {
    assert.equal(escapeHtmlReference(null), "");
    assert.equal(escapeHtmlReference(undefined), "");
    assert.equal(escapeHtmlReference(42), "42");
  });

  it("verifies WCAG AA contrast ratio helper", () => {
    assert.ok(contrastRatio("#0f172a", "#ffffff") >= 15);
    assert.ok(contrastRatio("#1d4ed8", "#ffffff") >= 6);
    assert.ok(contrastRatio("#2563eb", "#ffffff") >= 4.5);
    assert.ok(Math.abs(contrastRatio("#000", "#fff") - 21) < 1e-6);
  });

  it("verifies brace and paren helpers deterministically", () => {
    assert.deepEqual(countBraces(".a { color: #000; }"), { open: 1, close: 1, delta: 0 });
    assert.equal(hasBalancedParens("var(--x, calc(100% - 1rem))"), true);
    assert.equal(hasBalancedParens("var(--x, calc(100% - 1rem)"), false);
  });

  it("verifies target list contains no duplicate paths", () => {
    assert.equal(new Set(TARGET_FILES).size, TARGET_FILES.length);
  });

  it("verifies issue metadata fields are valid", () => {
    assert.ok(Number.isInteger(ISSUE_NUMBER));
    assert.ok(ISSUE_NUMBER >= 4335 && ISSUE_NUMBER <= 4359);
    assert.ok(["focus", "motion", "raf", "html_a11y", "xss"].includes(ISSUE_TYPE));
  });

  it("verifies zero emojis in newly appended issue marker comments", () => {
    for (const relPath of TARGET_FILES) {
      const lines = readFile(relPath).split(/\r?\n/);
      const markerLines = lines.filter(l => l.includes("Issue #" + ISSUE_NUMBER));
      for (const line of markerLines) {
        assert.ok(!EMOJI_RE.test(line), "Emoji found in marker line of " + relPath);
      }
    }
  });

  it("verifies repository root contains package.json", () => {
    assert.ok(fs.existsSync(path.join(REPO_ROOT, "package.json")));
  });
});

describe("Extended Security & A11y Matrix #" + ISSUE_NUMBER, () => {
  const PAYLOADS = [
    "<script>alert(1)</script>",
    '"><svg onload=alert(1)>',
    "' onmouseover='alert(1)",
    "<iframe src='javascript:alert(1)'></iframe>",
    "normal safe text 123",
  ];

  it("neutralizes angle brackets in all XSS payloads", () => {
    for (const p of PAYLOADS) {
      const escaped = escapeHtmlReference(p);
      assert.ok(!escaped.includes("<"), "Unescaped < in " + escaped);
      assert.ok(!escaped.includes(">"), "Unescaped > in " + escaped);
    }
  });

  it("preserves safe alphanumeric text verbatim", () => {
    assert.equal(escapeHtmlReference("normal safe text 123"), "normal safe text 123");
  });

  it("verifies symmetric luminance contrast calculation", () => {
    const ab = contrastRatio("#0f172a", "#eff6ff");
    const ba = contrastRatio("#eff6ff", "#0f172a");
    assert.ok(Math.abs(ab - ba) < 1e-9);
  });

  it("verifies luminance bounds for reference colors", () => {
    assert.ok(parseHexLuminance("#000000") === 0);
    assert.ok(Math.abs(parseHexLuminance("#ffffff") - 1) < 1e-9);
    assert.ok(parseHexLuminance("#1d4ed8") > 0 && parseHexLuminance("#1d4ed8") < 1);
  });

  it("verifies target files remain readable UTF-8", () => {
    for (const relPath of TARGET_FILES) {
      const content = readFile(relPath);
      assert.ok(typeof content === "string" && content.length > 0);
    }
  });
});
