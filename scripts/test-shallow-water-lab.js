const test = require('node:test');
const assert = require('node:assert/strict');
const SW = require('../assets/js/shallow-water-lab.js');

test('Shallow-water solver conserves total water mass and preserves lake-at-rest equilibrium', () => {
  const lake = SW.createShallowWater(50, false);
  for (let k = 0; k < 20; k++) SW.stepLaxFriedrichs(lake, 0.05);
  for (let i = 0; i < lake.n; i++) {
    assert.ok(Math.abs(lake.h[i] - 1.0) < 1e-12, 'Lake-at-rest height must stay 1.0');
    assert.ok(Math.abs(lake.hu[i]) < 1e-12, 'Lake-at-rest momentum must stay 0');
  }

  const dam = SW.createShallowWater(60, true);
  const m0 = SW.totalMass(dam);
  for (let k = 0; k < 20; k++) SW.stepLaxFriedrichs(dam, 0.05);
  const m1 = SW.totalMass(dam);
  assert.ok(Math.abs(m1 - m0) < 1e-9, `Mass drifted from ${m0} to ${m1}`);
});
