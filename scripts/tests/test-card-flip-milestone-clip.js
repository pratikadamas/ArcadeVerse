const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "../..");
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");

test("card-flip-manual.css enables preserve-3d and overflow visible on flipped cards", () => {
  const css = read("assets/css/card-flip-manual.css");
  assert.ok(css.includes("preserve-3d"), "Expected transform-style: preserve-3d");
  assert.ok(css.includes("overflow: visible"), "Expected overflow: visible for flipped cards");
  assert.ok(css.includes("backface-visibility: hidden"), "Expected backface-visibility: hidden");
});

test("play-milestones.css offsets milestone badges below top-left category pills", () => {
  const css = read("features/play-milestones_pratikadamas/feature.css");
  assert.ok(css.includes(".milestone-badge"), "Expected .milestone-badge rule");
  assert.ok(css.includes("top: 2.75rem"), "Expected vertical offset to prevent overlap");
});
