/**
 * Regression test suite for Issue #4402 (PR #4862)
 * Verifies assets/css/halloween.css is loaded conditionally instead of
 * blocking every page load year-round.
 */
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const INDEX_PATH = path.resolve(__dirname, "..", "index.html");

function readIndex() {
  return fs.readFileSync(INDEX_PATH, "utf8");
}

describe("Issue #4402 (conditional seasonal halloween.css)", () => {
  it("does not unconditionally link halloween.css in head", () => {
    const html = readIndex();
    assert.ok(!/<link[^>]+href="assets\/css\/halloween\.css[^"]*"/i.test(html), "Unconditional halloween.css link found");
  });

  it("loads halloween.css conditionally for October or seasonal opt-in", () => {
    const html = readIndex();
    assert.ok(html.includes("getMonth() === 9"));
    assert.ok(html.includes("assets/css/halloween.css?v=20261103"));
    assert.ok(html.includes('localStorage.getItem("arcadeverse_seasonal")'));
  });
});
