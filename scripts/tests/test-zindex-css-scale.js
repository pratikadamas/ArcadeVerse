const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "../..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");
test("style.css defines semantic z-index scale tokens in ascending order", () => {
  const css = read("assets/css/style.css");
  const tokens = ["--z-navbar","--z-dock","--z-drawer","--z-toast","--z-modal","--z-critical-dialog"];
  const values = tokens.map((t) => { const m = css.match(new RegExp(`${t}\\s*:\\s*(\\d+)`)); assert.ok(m); return Number(m[1]); });
  for (let i = 1; i < values.length; i++) assert.ok(values[i] > values[i - 1]);
});
test("a11y-engine.css, mobile-dock.css and trophy-card.css use semantic tokens", () => {
  assert.ok(read("assets/css/a11y-engine.css").includes("var(--z-drawer"));
  assert.ok(read("assets/css/mobile-dock.css").includes("var(--z-dock"));
  assert.ok(read("features/trophy-card_Babin123456/feature.css").includes("var(--z-modal"));
});
