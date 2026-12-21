const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");
test("pwa-cache-prewarmer.js guards against duplicate stylesheet injection", () => {
  assert.ok(read("assets/js/pwa-cache-prewarmer.js").includes('querySelector(\'link[href*="pwa-cache-prewarmer.css"]\')'));
});
test("network-detector.js guards document.body readiness and removes stale 118 fallback", () => {
  const js = read("assets/js/network-detector.js");
  assert.ok(js.includes("if (!document.body)"));
  assert.ok(!js.includes("return 118;"));
});
