const test = require('node:test');
const assert = require('node:assert/strict');
const { softKneeThreshold, buildMipPyramidDimensions } = require('../assets/js/kawase-hdr-bloom-lab.js');

test('Kawase soft-knee threshold is non-negative and pyramid halves dimensions', () => {
  assert.equal(softKneeThreshold(0.1, 1.0, 0.2), 0);
  assert.ok(softKneeThreshold(2.0, 1.0, 0.5) > 0);
  const dims = buildMipPyramidDimensions(512, 256, 5);
  assert.equal(dims.length, 5);
  assert.deepEqual(dims[1], { width: 256, height: 128 });
  assert.deepEqual(dims[4], { width: 32, height: 16 });
});
