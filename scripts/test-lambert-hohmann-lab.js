const test = require('node:test');
const assert = require('node:assert/strict');
const { hohmannTransfer, orbitalPeriod } = require('../assets/js/lambert-hohmann-lab.js');

test('Hohmann transfer satisfies vis-viva delta-V sums and Kepler 3rd law', () => {
  const res = hohmannTransfer(1.496e8, 2.279e8);
  assert.ok(Math.abs(res.totalDv - (res.dv1 + res.dv2)) < 1e-9);
  assert.ok(res.totalDv > 5.0 && res.totalDv < 6.5);

  const t1 = orbitalPeriod(1);
  const t4 = orbitalPeriod(4);
  assert.ok(Math.abs(t4 / t1 - 8.0) < 1e-6);
});
