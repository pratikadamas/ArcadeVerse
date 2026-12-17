const test = require('node:test');
const assert = require('node:assert/strict');
const { mobiusPan, isHyperbolicTessellation } = require('../assets/js/poincare-hyperbolic-tiling.js');

test('Poincare Mobius isometry preserves unit circle boundary and hyperbolic condition', () => {
  const z = [Math.cos(0.7), Math.sin(0.7)];
  const a = [0.35, -0.25];
  const out = mobiusPan(z, a);
  const mag = Math.hypot(out[0], out[1]);
  assert.ok(Math.abs(mag - 1.0) < 1e-12);
  assert.equal(isHyperbolicTessellation(5, 4), true);
  assert.equal(isHyperbolicTessellation(4, 4), false);
});
