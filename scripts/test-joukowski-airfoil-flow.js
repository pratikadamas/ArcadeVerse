const test = require('node:test');
const assert = require('node:assert/strict');
const { joukowskiMap, liftCoefficient } = require('../assets/js/joukowski-airfoil-flow.js');

test('Joukowski conformal map and lift coefficient 2*pi*sin(alpha) behave accurately', () => {
  const te = joukowskiMap(1.0, 0.0, 1.0);
  assert.ok(Math.abs(te.wx - 2.0) < 1e-12 && Math.abs(te.wy) < 1e-12);
  const cl = liftCoefficient(0.1);
  assert.ok(Math.abs(cl - 2 * Math.PI * Math.sin(0.1)) < 1e-12);
});
