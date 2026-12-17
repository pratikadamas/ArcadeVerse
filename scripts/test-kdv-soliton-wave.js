const test = require('node:test');
const assert = require('node:assert/strict');
const { simulateKdvCollision } = require('../assets/js/kdv-soliton-wave.js');

test('KdV Zabusky-Kruskal scheme conserves wave mass and momentum', () => {
  const res = simulateKdvCollision({ steps: 250, dt: 0.001 });
  const massDiff = Math.abs(res.finalInvariants.mass - res.initialInvariants.mass);
  const momDiff = Math.abs(res.finalInvariants.momentum - res.initialInvariants.momentum);

  assert.ok(massDiff < 1e-3, `Mass not conserved: ${massDiff}`);
  assert.ok(momDiff < 5e-2, `Momentum drift too high: ${momDiff}`);
  assert.ok(res.finalInvariants.peak > 0.5);
});
