const test = require('node:test');
const assert = require('node:assert/strict');
const FFT2D = require('../assets/js/image-fft-2d-lab.js');

test('2D FFT/IFFT round-trip reconstruction accuracy max |err| < 1e-5', () => {
  const N = 16;
  const orig = new Float64Array(N * N);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      orig[y * N + x] = Math.sin(x * 0.5) + Math.cos(y * 0.3);
    }
  }
  const re = orig.slice();
  const im = new Float64Array(N * N);
  FFT2D.fft2d(re, im, N, false);
  FFT2D.fft2d(re, im, N, true);

  let maxErr = 0;
  for (let i = 0; i < orig.length; i++) {
    const err = Math.abs(re[i] - orig[i]);
    if (err > maxErr) maxErr = err;
  }
  assert.ok(maxErr < 1e-5, `2D FFT round-trip error ${maxErr} exceeds 1e-5`);
});
