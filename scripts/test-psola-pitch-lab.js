const test = require('node:test');
const assert = require('node:assert/strict');
const PSOLA = require('../assets/js/psola-pitch-lab.js');

test('PSOLA 1.0x unity pitch preservation and autocorrelation period detection', () => {
  const N = 600;
  const period = 40;
  const sig = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    sig[i] = Math.sin((2 * Math.PI * i) / period);
  }

  const detected = PSOLA.estimatePitchPeriod(sig, 20, 100);
  assert.ok(Math.abs(detected - period) <= 1, `Expected period ~${period}, got ${detected}`);

  const unity = PSOLA.psolaShift(sig, period, 1.0);
  let maxErr = 0;
  for (let i = 60; i < N - 60; i++) {
    const err = Math.abs(unity[i] - sig[i]);
    if (err > maxErr) maxErr = err;
  }
  assert.ok(maxErr < 1e-6, `Unity PSOLA error ${maxErr} exceeds 1e-6`);
});
