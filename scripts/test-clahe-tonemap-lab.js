const test = require('node:test');
const assert = require('node:assert/strict');
const { applyClahe, acesFilmic } = require('../assets/js/clahe-tonemap-lab.js');

test('CLAHE LUT is monotonic and bounded in [0, 255]', () => {
  const luma = new Uint8ClampedArray([10, 20, 20, 40, 80, 120, 200, 240]);
  const { output, lut } = applyClahe(luma, 2.5);
  for (let i = 1; i < lut.length; i++) {
    assert.ok(lut[i] >= lut[i - 1], `non-monotonic at ${i}`);
  }
  for (let i = 0; i < output.length; i++) {
    assert.ok(output[i] >= 0 && output[i] <= 255);
  }
  assert.ok(acesFilmic(1.0) > 0.7 && acesFilmic(1.0) <= 1.0);
});
