const test = require('node:test');
const assert = require('node:assert/strict');
const FEM = require('../assets/js/fem-elastic-fracture.js');

test('CST FEM has zero stress on rest element and positive-definite strain energy when stretched', () => {
  const p0 = { x: 0, y: 0 }, p1 = { x: 1, y: 0 }, p2 = { x: 0, y: 1 };
  const rest = FEM.computeTriangleStrainAndStress(p0, p1, p2, p0, p1, p2, 10, 15);
  assert.ok(rest.vonMises < 1e-12);
  assert.ok(rest.energy < 1e-12);

  const stretched = FEM.computeTriangleStrainAndStress(p0, p1, p2, p0, { x: 1.2, y: 0 }, p2, 10, 15);
  assert.ok(stretched.vonMises > 0);
  assert.ok(stretched.energy > 0);
});
