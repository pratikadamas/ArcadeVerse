const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const iwb = require('../assets/js/internal-wave-buoyancy.js');

test('group vs phase velocity perpendicular dispersion orthogonality', () => {
  const bv = iwb.computeBruntVaisalaN2(1.225, -0.02, 9.81);
  assert.equal(bv.stable, true);
  assert.equal(bv.convectiveInstability, false);

  const vel = iwb.computeInternalWaveVelocities(0.03, 0.05, bv.N);
  const dot = vel.cp.x * vel.cg.x + vel.cp.z * vel.cg.z;
  assert.ok(Math.abs(dot) < 1e-12, `expected cp . cg == 0, got ${dot}`);
});

test('convective instability detection (N^2 < 0) and bounded ray-step', () => {
  const unstable = iwb.computeBruntVaisalaN2(1.225, 0.05, 9.81);
  assert.ok(unstable.n2 < 0);
  assert.equal(unstable.convectiveInstability, true);
  assert.equal(unstable.N, 0);

  const ray = iwb.traceParcelRay(1.0, 0, 0.2, 0.05, 100);
  assert.equal(ray.length, 101);
  for (const pt of ray) {
    assert.ok(Number.isFinite(pt.z) && Math.abs(pt.z) < 2.0);
  }
  assert.throws(() => iwb.computeBruntVaisalaN2(0, 0.1), RangeError);
});

test('zero Unicode emojis across JS, CSS, and test files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../assets/js/internal-wave-buoyancy.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../assets/css/internal-wave-buoyancy.css'), 'utf8');
  const testSrc = fs.readFileSync(__filename, 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(testSrc), false, 'Test file must not contain Unicode emojis');
});
