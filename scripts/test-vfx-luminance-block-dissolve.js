const test = require("node:test");
const assert = require("node:assert/strict");
const mod = require("../assets/js/vfx-luminance-block-dissolve.js");

test("ArcadeVfxLuminanceBlockDissolve exposes complete API surface", () => {
  assert.equal(typeof mod.clamp, "function");
  assert.equal(typeof mod.lerp, "function");
  assert.equal(typeof mod.smoothstep, "function");
  assert.equal(typeof mod.escapeHtml, "function");
  assert.equal(typeof mod.createRng, "function");
  assert.equal(typeof mod.envelope, "function");
  assert.equal(typeof mod.springStep, "function");
  assert.equal(typeof mod.computeMetrics, "function");
  assert.equal(typeof mod.computeFrame, "function");
  assert.equal(typeof mod.sampleSequence, "function");
  assert.equal(typeof mod.simulateSpring, "function");
  assert.equal(typeof mod.buildSummary, "function");
  assert.equal(typeof mod.createController, "function");
});

test("ArcadeVfxLuminanceBlockDissolve clamps invalid and out-of-range inputs safely", () => {
  assert.equal(mod.clamp(NaN, 0, 10), 0);
  assert.equal(mod.clamp(Infinity, 0, 10), 0);
  assert.equal(mod.clamp(25, 0, 10), 10);
  assert.equal(mod.clamp(-5, 0, 10), 0);
  assert.equal(mod.lerp(10, 20, 0.5), 15);
  assert.equal(mod.escapeHtml("<tag>&\"'"), "&lt;tag&gt;&amp;&quot;&#39;");
});

test("ArcadeVfxLuminanceBlockDissolve produces deterministic PRNG sequences and valid summaries", () => {
  const seqA = mod.sampleSequence(12, 1337, { amplitude: 1.5 });
  const seqB = mod.sampleSequence(12, 1337, { amplitude: 1.5 });
  assert.deepEqual(seqA, seqB);
  assert.equal(seqA.length, 12);
  const summary = mod.buildSummary(seqA);
  assert.equal(summary.offsetStats.count, 12);
  assert.ok(summary.opacityStats.min >= 0 && summary.opacityStats.max <= 1);
});

test("ArcadeVfxLuminanceBlockDissolve simulates critically damped spring convergence", () => {
  const trace = mod.simulateSpring(1, 120, 0.016, { stiffness: 180, damping: 26 });
  assert.equal(trace.length, 120);
  const finalVal = trace[trace.length - 1].value;
  assert.ok(Math.abs(finalVal - 1) < 0.05, "Expected convergence near 1.0, got " + finalVal);
});

test("ArcadeVfxLuminanceBlockDissolve controller handles reducedMotion and clean teardown", () => {
  const ctrl = mod.createController({ reducedMotion: true, durationMs: 120 });
  let done = false;
  ctrl.trigger(null, () => { done = true; });
  assert.equal(done, true);
  assert.equal(ctrl.isActive(), false);
  const state = ctrl.getState();
  assert.equal(state.runCount, 1);
  ctrl.destroy();
  assert.equal(ctrl.isActive(), false);
});
