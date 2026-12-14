const test = require('node:test');
const assert = require('node:assert/strict');
const ssss = require('../assets/js/ssss-diffusion.js');

test('SSSS separable kernel weights sum to 1.0 and are symmetric', () => {
  const k = ssss.buildSeparableKernel(4, 2.5);
  assert.equal(k.length, 9);
  const sum = k.reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(sum - 1.0) < 1e-9);
  assert.ok(Math.abs(k[0] - k[8]) < 1e-12);
});
