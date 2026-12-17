const test = require('node:test');
const assert = require('node:assert/strict');
const { stepAdi1D } = require('../assets/js/thermal-adi-solver.js');

test('ADI Thomas tridiagonal sweep is unconditionally stable for large Fo > 5 and conserves heat', () => {
  const u0 = Float64Array.from({ length: 32 }, (_, i) => (i === 16 ? 100 : 20));
  const sum0 = u0.reduce((a, b) => a + b, 0);
  const u1 = stepAdi1D(u0, 6.0);
  const sum1 = u1.reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(sum1 - sum0) < 1e-9);
  assert.ok(u1.every((v) => v >= 19.999 && v <= 100.001));
});
