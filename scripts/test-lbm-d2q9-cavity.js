const test = require('node:test');
const assert = require('node:assert/strict');
const LBM = require('../assets/js/lbm-d2q9-cavity.js');

test('D2Q9 equilibrium weights sum to 1 and streaming conserves total mass', () => {
  const wSum = LBM.WEIGHTS.reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(wSum - 1.0) < 1e-12, `Weight sum ${wSum} != 1`);

  const grid = LBM.createGrid(16, 16);
  const m0 = LBM.totalMass(grid);
  for (let k = 0; k < 5; k++) LBM.stepLBM(grid);
  const m1 = LBM.totalMass(grid);
  assert.ok(Math.abs(m1 - m0) < 1e-9, `Mass drifted from ${m0} to ${m1}`);
});
