const test = require('node:test');
const assert = require('node:assert/strict');
const { sgInnerProduct } = require('../assets/js/spherical-gaussian-brdf-lab.js');

test('Spherical Gaussian inner product is non-negative and maximal when aligned', () => {
  const sg1 = { axis: [0, 0, 1], sharpness: 8, amplitude: 1 };
  const sgAligned = { axis: [0, 0, 1], sharpness: 8, amplitude: 1 };
  const sgOrtho = { axis: [1, 0, 0], sharpness: 8, amplitude: 1 };

  const iAligned = sgInnerProduct(sg1, sgAligned);
  const iOrtho = sgInnerProduct(sg1, sgOrtho);
  assert.ok(iAligned > iOrtho && iOrtho >= 0);
});
