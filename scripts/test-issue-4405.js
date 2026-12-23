/**
 * Regression test suite for Issue #4405 (PR #4865)
 * Verifies leaderboard.html deduplicates card-quickpeek.css and loads
 * Google Fonts without blocking initial render.
 */
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const LB_PATH = path.resolve(__dirname, "..", "leaderboard.html");

function readLb() {
  return fs.readFileSync(LB_PATH, "utf8");
}

describe("Issue #4405 (leaderboard.html asset deduplication)", () => {
  it("loads assets/css/card-quickpeek.css exactly once", () => {
    const html = readLb();
    const matches = html.match(/href="assets\/css\/card-quickpeek\.css"/g) || [];
    assert.equal(matches.length, 1, "Expected 1 card-quickpeek.css link, found " + matches.length);
  });

  it("loads Google Fonts stylesheet non-blockingly with noscript fallback", () => {
    const html = readLb();
    assert.ok(html.includes('media="print" onload="this.media=\'all\'"'));
    assert.ok(html.includes("<noscript><link href=\"https://fonts.googleapis.com/"));
  });

  it("contains no duplicate stylesheet hrefs in head", () => {
    const head = readLb().split("</head>")[0] || "";
    const hrefs = [...head.matchAll(/<link[^>]+rel="stylesheet"[^>]+href="([^"]+)"/gi)].map(m => m[1]);
    const unique = new Set(hrefs);
    assert.equal(unique.size, hrefs.length, "Duplicate stylesheet hrefs remain in leaderboard.html");
  });
});
