const test = require('node:test');
const assert = require('node:assert/strict');
const Spectral = require('../assets/js/spectral-freeze-lab.js');

test('FFT/IFFT round-trip reconstruction error < 1e-6 and Parseval energy preservation', () => {
  const n = 256;
  const orig = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    orig[i] = Math.sin((2 * Math.PI * 7 * i) / n) + 0.4 * Math.cos((2 * Math.PI * 19 * i) / n);
  }

  const re = orig.slice();
  const im = new Float64Array(n);
  Spectral.fft(re, im, false);

  let timeEnergy = 0;
  let freqEnergy = 0;
  for (let i = 0; i < n; i++) {
    timeEnergy += orig[i] * orig[i];
    freqEnergy += (re[i] * re[i] + im[i] * im[i]) / n;
  }
  assert.ok(Math.abs(timeEnergy - freqEnergy) < 1e-6, `Parseval mismatch: ${timeEnergy} vs ${freqEnergy}`);

  Spectral.fft(re, im, true);
  let maxErr = 0;
  for (let i = 0; i < n; i++) {
    const err = Math.abs(re[i] - orig[i]);
    if (err > maxErr) maxErr = err;
  }
  assert.ok(maxErr < 1e-6, `Round-trip error ${maxErr} exceeds 1e-6`);
});
