const test = require('node:test');
const assert = require('node:assert/strict');
const { duffingDeriv, integrateDuffingRK4 } = require('../assets/js/duffing-chaos-lab.js');

test('Duffing oscillator preserves fixed points and bounded trajectories', () => {
  for (const xEq of [-1, 0, 1]) {
    const [dx, dv] = duffingDeriv(xEq, 0, 0, { delta: 0.25, gamma: 0, omega: 1.2 });
    assert.equal(dx, 0);
    assert.equal(dv, 0);
  }
  const traj = integrateDuffingRK4(0.8, 0.1, 300, 0.02, { delta: 0.25, gamma: 0.35, omega: 1.2 });
  for (const pt of traj) {
    assert.ok(Number.isFinite(pt.x) && Math.abs(pt.x) < 3.0);
    assert.ok(Number.isFinite(pt.v) && Math.abs(pt.v) < 3.0);
  }
});
