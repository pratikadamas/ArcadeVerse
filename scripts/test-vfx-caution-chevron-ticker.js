const test = require("node:test");
const assert = require("node:assert/strict");
const mod = require("../assets/js/vfx-caution-chevron-ticker.js");

test("ArcadeVfxCautionChevronTicker exports deterministic helpers", () => {
  assert.equal(typeof mod.clamp, "function");
  assert.equal(typeof mod.envelope, "function");
  assert.equal(typeof mod.computeFrame, "function");
  assert.equal(typeof mod.sampleSequence, "function");
  assert.equal(typeof mod.createController, "function");
});

test("ArcadeVfxCautionChevronTicker clamps and computes bounded envelopes", () => {
  assert.equal(mod.clamp(5, 0, 1), 1);
  assert.equal(mod.clamp(-2, 0, 1), 0);
  const f0 = mod.computeFrame(0, { amplitude: 2 });
  const f1 = mod.computeFrame(0.5, { amplitude: 2 });
  assert.equal(f0.t, 0);
  assert.ok(f1.opacity >= 0 && f1.opacity <= 1);
});

test("ArcadeVfxCautionChevronTicker generates deterministic PRNG sequences", () => {
  const a = mod.sampleSequence(8, 42);
  const b = mod.sampleSequence(8, 42);
  assert.deepEqual(a, b);
  assert.equal(a.length, 8);
});
