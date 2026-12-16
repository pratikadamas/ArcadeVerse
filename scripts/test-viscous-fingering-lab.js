const test = require('node:test');
const assert = require('node:assert/strict');
const { HeleShawGrid } = require('../assets/js/viscous-fingering-lab.js');

test('Hele-Shaw SOR relaxation decays Laplace residual and grows deterministic fingers', () => {
  const g1 = new HeleShawGrid(24, 101);
  const res1 = g1.relaxPressureSOR(1.6, 5);
  const res2 = g1.relaxPressureSOR(1.6, 40);
  assert.ok(res2 < res1, `Expected SOR residual ${res2} < ${res1}`);

  for (let i = 0; i < 15; i++) g1.growStep(1.5);
  assert.equal(g1.countActive(), 16);
});
