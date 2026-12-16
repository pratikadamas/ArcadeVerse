const test = require('node:test');
const assert = require('node:assert/strict');
const { besselJ, generateTZFM } = require('../assets/js/through-zero-fm.js');

test('Bessel J_n(beta) sideband power sums to 1 and TZFM waveform is bounded', () => {
  const beta = 2.4;
  let powerSum = 0;
  for (let n = -10; n <= 10; n++) {
    const j = besselJ(n, beta);
    powerSum += j * j;
  }
  assert.ok(Math.abs(powerSum - 1.0) < 1e-6, `Expected Bessel power sum 1.0, got ${powerSum}`);

  const wave = generateTZFM(220, 440, 3.0, 48000, 128);
  assert.equal(wave.length, 128);
  assert.ok(wave.every((v) => Number.isFinite(v) && Math.abs(v) <= 1.0));
});
