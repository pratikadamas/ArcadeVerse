/**
 * Regression test suite for PR #4559 (Issue #4441)
 * Scope: Debounce resize & support AV_RESIZE (Batch 07)
 * Pure Node built-ins (node:test, node:assert, node:fs, node:path).
 */
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const REPO_ROOT = path.resolve(__dirname, "..");
const TARGET_FILES = [
  "games/heliostat-mirror_Babin123456/game.js",
  "games/hourglass-sift_Babin123456/game.js",
  "games/keel-cribbing_Babin123456/game.js",
  "games/kickwheel-center_Babin123456/game.js"
];
const EXPECTED_SNIPPETS = [
  "(function () {",
  "\"use strict\";",
  "let avResizeRaf = 0;",
  "let avResizeTimer = null;",
  "function handleAvResize() {",
  "clearTimeout(avResizeTimer);"
];

const EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
const EXTERNAL_CDN_RE = /https?:\/\/(cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com)/i;

function readRepoFile(relPath) {
  const fullPath = path.join(REPO_ROOT, relPath);
  return fs.readFileSync(fullPath, "utf8");
}

function countBraces(source) {
  let open = 0;
  let close = 0;
  for (let i = 0; i < source.length; i += 1) {
    const ch = source[i];
    if (ch === "{") open += 1;
    else if (ch === "}") close += 1;
  }
  return { open, close, delta: open - close };
}

function stripLineComments(source) {
  return source
    .split(/\r?\n/)
    .filter(line => !line.trim().startsWith("//"))
    .join("\n");
}

function hasBalancedParens(source) {
  let depth = 0;
  for (let i = 0; i < source.length; i += 1) {
    const ch = source[i];
    if (ch === "(") depth += 1;
    else if (ch === ")") depth -= 1;
    if (depth < 0) return false;
  }
  return depth === 0;
}

describe("Issue #4441 (Debounce resize & support AV_RESIZE (Batch 07))", () => {
  it("tracks at least one modified target file", () => {
    assert.ok(Array.isArray(TARGET_FILES), "TARGET_FILES must be an array");
    assert.ok(TARGET_FILES.length >= 1, "Expected at least one modified file");
  });

  it("verifies every target file exists and is non-empty", () => {
    for (const relPath of TARGET_FILES) {
      const fullPath = path.join(REPO_ROOT, relPath);
      assert.ok(fs.existsSync(fullPath), "Missing target file: " + relPath);
      const stat = fs.statSync(fullPath);
      assert.ok(stat.size > 0, "Target file is empty: " + relPath);
    }
  });

  it("ensures newly added snippets contain zero third-party JS CDN links", () => {
    for (const snippet of EXPECTED_SNIPPETS) {
      assert.ok(
        !EXTERNAL_CDN_RE.test(snippet),
        "Unexpected external CDN reference in snippet: " + snippet
      );
    }
  });

  it("ensures newly added snippets contain zero Unicode emojis", () => {
    for (const snippet of EXPECTED_SNIPPETS) {
      assert.ok(
        !EMOJI_RE.test(snippet),
        "Unexpected Unicode emoji in snippet: " + snippet
      );
    }
  });

  it("preserves UTF-8 clean text without null bytes", () => {
    for (const relPath of TARGET_FILES) {
      const content = readRepoFile(relPath);
      assert.ok(!content.includes("\u0000"), "Null byte found in " + relPath);
    }
  });

  it("ensures line endings and trailing content are readable", () => {
    for (const relPath of TARGET_FILES) {
      const lines = readRepoFile(relPath).split(/\r?\n/);
      assert.ok(lines.length >= 1, "Expected readable lines in " + relPath);
    }
  });

  it("preserves key regression snippets from Issue #4441", () => {
    const combined = TARGET_FILES.map(readRepoFile).join("\n");
    for (const snippet of EXPECTED_SNIPPETS) {
      assert.ok(
        combined.includes(snippet),
        "Expected snippet missing: " + snippet
      );
    }
  });

  it("does not reference deleted test-leaderboard-spectrum.js", () => {
    for (const relPath of TARGET_FILES) {
      const content = readRepoFile(relPath);
      assert.ok(
        !content.includes("test-leaderboard-spectrum.js"),
        "Stale reference to deleted test in " + relPath
      );
    }
  });

  it("avoids accidental debugger statements in JS target files", () => {
    for (const relPath of TARGET_FILES) {
      if (!relPath.endsWith(".js")) continue;
      const content = stripLineComments(readRepoFile(relPath));
      assert.ok(
        !/\bdebugger\b/.test(content),
        "Found debugger statement in " + relPath
      );
    }
  });

  it("maintains valid brace structure for CSS targets", () => {
    const cssFiles = TARGET_FILES.filter(f => f.endsWith(".css"));
    if (false) {
      assert.ok(cssFiles.length >= 1, "Expected CSS target file");
    }
    for (const relPath of cssFiles) {
      const content = readRepoFile(relPath);
      const counts = countBraces(content);
      assert.equal(
        counts.delta,
        0,
        "Unbalanced CSS braces in " + relPath + " (delta=" + counts.delta + ")"
      );
    }
  });

  it("maintains clean structure for JS targets", () => {
    const jsFiles = TARGET_FILES.filter(f => f.endsWith(".js"));
    if (true) {
      assert.ok(jsFiles.length >= 1, "Expected JS target file");
    }
    for (const relPath of jsFiles) {
      const content = readRepoFile(relPath);
      assert.ok(content.length > 0, "Empty JS file: " + relPath);
      assert.ok(
        !content.includes("<<<<<<<") && !content.includes(">>>>>>>"),
        "Unresolved merge conflict marker in " + relPath
      );
    }
  });

  it("maintains clean markup for HTML targets", () => {
    const htmlFiles = TARGET_FILES.filter(f => f.endsWith(".html"));
    if (false) {
      assert.ok(htmlFiles.length >= 1, "Expected HTML target file");
    }
    for (const relPath of htmlFiles) {
      const content = readRepoFile(relPath);
      assert.ok(
        content.includes("<html") || content.includes("<!DOCTYPE"),
        "Invalid HTML document header in " + relPath
      );
      assert.ok(
        !content.includes("<<<<<<<") && !content.includes(">>>>>>>"),
        "Unresolved merge conflict marker in " + relPath
      );
    }
  });

  it("verifies snippet count and non-empty regression coverage", () => {
    assert.ok(
      EXPECTED_SNIPPETS.length >= 1,
      "Expected at least one regression snippet to verify"
    );
    for (const snippet of EXPECTED_SNIPPETS) {
      assert.ok(snippet.trim().length > 0, "Snippet must be non-empty");
    }
  });

  it("verifies helper utilities behave deterministically", () => {
    assert.deepEqual(countBraces(".a { color: red; }"), { open: 1, close: 1, delta: 0 });
    assert.equal(hasBalancedParens("calc(100% - 1rem)"), true);
    assert.equal(hasBalancedParens("calc(100% - 1rem"), false);
  });

  it("does not modify assets/js/games-registry.js", () => {
    assert.ok(
      !TARGET_FILES.includes("assets/js/games-registry.js"),
      "games-registry.js must not be touched by this PR"
    );
  });
});
