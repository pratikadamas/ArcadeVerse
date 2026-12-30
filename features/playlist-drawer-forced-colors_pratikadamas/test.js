"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const mod = require("./feature.js");

test("selected and focused states remain distinguishable using system color keywords", () => {
  const idle = mod.resolveForcedColorsStyle({ selected: false, focused: false });
  const selected = mod.resolveForcedColorsStyle({ selected: true, focused: false });
  const focused = mod.resolveForcedColorsStyle({ selected: false, focused: true });

  assert.equal(idle.borderColor, "ButtonBorder");
  assert.equal(selected.backgroundColor, "Highlight");
  assert.equal(selected.color, "HighlightText");
  assert.equal(focused.outlineColor, "Highlight");
  assert.notEqual(selected.backgroundColor, focused.backgroundColor);
});
