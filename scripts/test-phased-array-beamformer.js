const test = require('node:test');
const assert = require('node:assert/strict');
const { computeArrayFactor } = require('../assets/js/phased-array-beamformer.js');

test('Phased-array beamformer achieves unit main-lobe peak at steering angle theta0', () => {
  const theta0 = 0.45;
  const peak = computeArrayFactor(8, 0.5, theta0, theta0);
  const off = computeArrayFactor(8, 0.5, theta0 + 0.5, theta0);
  assert.ok(Math.abs(peak - 1.0) < 1e-12);
  assert.ok(off < peak);
});
