const test = require('node:test');
const assert = require('node:assert/strict');
const fir = require('../assets/js/remez-fir-designer.js');

test('linear-phase FIR coefficients are strictly symmetric and sum to unity', () => {
  const h = fir.designLinearPhaseFIR({ taps: 35, cutoffNorm: 0.25, beta: 6.5 });
  assert.equal(h.length, 35);

  let sum = 0;
  for (let i = 0; i < h.length; i++) {
    sum += h[i];
    assert.ok(Math.abs(h[i] - h[h.length - 1 - i]) < 1e-12, `Asymmetry at index ${i}`);
  }
  assert.ok(Math.abs(sum - 1.0) < 1e-10, `Expected unity DC gain, got ${sum}`);
});

test('stopband attenuation is below -45 dB for Kaiser beta=6.5', () => {
  const h = fir.designLinearPhaseFIR({ taps: 41, cutoffNorm: 0.2, beta: 6.5 });
  const db = fir.computeMagnitudeResponseDb(h, 256);
  assert.ok(Math.abs(db[0]) < 0.1, `DC gain should be ~0 dB, got ${db[0]}`);
  assert.ok(db[220] < -45, `Stopband attenuation should be < -45 dB, got ${db[220]}`);
});
