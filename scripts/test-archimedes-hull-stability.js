const test = require('node:test');
const assert = require('node:assert/strict');
const { computeRightingArm } = require('../assets/js/archimedes-hull-stability.js');

test('Symmetric hull has zero GZ at upright equilibrium and positive submerged area', () => {
  const hull = [[-2, -1], [2, -1], [2, 1], [-2, 1]];
  const upright = computeRightingArm(hull, 0, 0);
  assert.ok(Math.abs(upright.gz) < 1e-12);
  assert.ok(Math.abs(upright.submergedArea - 4.0) < 1e-10);
});
