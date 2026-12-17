const test = require('node:test');
const assert = require('node:assert/strict');
const { mdct, imdct, hzToBark } = require('../assets/js/mdct-psychoacoustic-lab.js');

test('MDCT/IMDCT achieves TDAC perfect reconstruction across overlapping blocks', () => {
  const N = 32;
  const M = N / 2;
  const signal = Array.from({ length: N + M }, (_, i) => Math.sin(i * 0.35) + 0.4 * Math.cos(i * 0.9));
  const y0 = imdct(mdct(signal.slice(0, N)));
  const y1 = imdct(mdct(signal.slice(M, M + N)));

  for (let i = 0; i < M; i += 1) {
    const recon = y0[M + i] + y1[i];
    assert.ok(Math.abs(recon - signal[M + i]) < 1e-10, `TDAC error at ${i}: ${recon} vs ${signal[M + i]}`);
  }
  assert.ok(hzToBark(1000) > 8 && hzToBark(1000) < 10);
});
