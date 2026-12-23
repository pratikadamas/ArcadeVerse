/**
 * Regression test suite for Issue #4403 (PR #4863)
 * Verifies embed.html eliminates blocking document.write() calls while
 * preserving <base href>, embed-game.css, and ordered script execution.
 */
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const EMBED_PATH = path.resolve(__dirname, "..", "embed.html");

function readEmbed() {
  return fs.readFileSync(EMBED_PATH, "utf8");
}

describe("Issue #4403 (embed.html non-blocking DOM loading)", () => {
  it("contains zero document.write() calls", () => {
    const html = readEmbed().replace(/\/\*[\s\S]*?\*\//g, "");
    assert.ok(!/document\.write\s*\(/i.test(html), "Found blocking document.write() in embed.html");
  });

  it("creates <base> and embed-game.css link via createElement", () => {
    const html = readEmbed();
    assert.ok(html.includes("document.createElement('base')"));
    assert.ok(html.includes("document.createElement('link')"));
    assert.ok(html.includes("assets/css/embed-game.css"));
  });

  it("loads games-registry.js then embed-game.js with async = false", () => {
    const html = readEmbed();
    assert.ok(html.includes("assets/js/games-registry.js"));
    assert.ok(html.includes("assets/js/embed-game.js"));
    assert.ok(html.includes("s.async = false"));
  });

  it("includes rel=noopener noreferrer on external credit link", () => {
    const html = readEmbed();
    assert.ok(html.includes('rel="noopener noreferrer"'));
  });
});
