const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "../..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");

test("pwa-cache-prewarmer.js guards against duplicate stylesheet injection", () => {
  const js = read("assets/js/pwa-cache-prewarmer.js");
  assert.ok(js.includes('querySelector(\'link[href*="pwa-cache-prewarmer.css"]\')'), "Expected stylesheet existence guard");
});

test("network-detector.js guards document.body readiness and removes stale 118 fallback", () => {
  const js = read("assets/js/network-detector.js");
  assert.ok(js.includes("if (!document.body)"), "Expected document.body readiness guard");
  assert.ok(!js.includes("return 118;"), "Stale hardcoded 118 fallback must be removed");
});
