const test = require('node:test');
const assert = require('node:assert/strict');
const Hilbert = require('../assets/js/hilbert-freq-shifter.js');

test('Hilbert FIR produces 90-degree quadrature phase difference (zero inner product)', () => {
  const sr = 8000;
  const N = 1024;
  const sig = new Float64Array(N);
  for (let n = 0; n < N; n++) {
    sig[n] = Math.sin((2 * Math.PI * 440 * n) / sr);
  }
  const { I, Q } = Hilbert.hilbertTransformFIR(sig, 31);
  let dot = 0;
  let normI = 0;
  let normQ = 0;
  for (let n = 100; n < N - 100; n++) {
    dot += I[n] * Q[n];
    normI += I[n] * I[n];
    normQ += Q[n] * Q[n];
  }
  const cosAngle = Math.abs(dot) / Math.sqrt(normI * normQ);
  assert.ok(cosAngle < 0.02, `I and Q should be orthogonal (90 deg), got cos=${cosAngle}`);
});

test('SSB frequency shifter shifts 440 Hz by +110 Hz to 550 Hz', () => {
  const sr = 8000;
  const N = 1024;
  const sig = new Float64Array(N);
  for (let n = 0; n < N; n++) {
    sig[n] = Math.sin((2 * Math.PI * 440 * n) / sr);
  }
  const shifted = Hilbert.shiftFrequencySSB(sig, sr, 110, 'upper');
  let corr550 = 0;
  let corr330 = 0;
  for (let n = 100; n < N - 100; n++) {
    corr550 += shifted[n] * Math.sin((2 * Math.PI * 550 * n) / sr);
    corr330 += shifted[n] * Math.sin((2 * Math.PI * 330 * n) / sr);
  }
  assert.ok(Math.abs(corr550) > 10 * Math.abs(corr330), 'Upper sideband should dominate lower sideband');
});
