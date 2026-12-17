const test = require('node:test');
const assert = require('node:assert/strict');
const { simulateSodTube, consToPrim } = require('../assets/js/riemann-sod-shock.js');

test('Sod shock-tube HLL solver preserves positive density/pressure and conserves mass and energy', () => {
  const res = simulateSodTube({ n: 80, steps: 40, dt: 0.001 });
  res.grid.forEach((U) => {
    const p = consToPrim(U);
    assert.ok(p.rho > 0 && p.p > 0);
  });
  assert.ok(Math.abs(res.finalTotals.mass - res.initialTotals.mass) < 1e-3);
  assert.ok(Math.abs(res.finalTotals.energy - res.initialTotals.energy) < 1e-2);
});
