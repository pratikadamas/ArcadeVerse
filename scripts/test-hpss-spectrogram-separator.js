const test = require('node:test');
const assert = require('node:assert/strict');
const { separateHPSS } = require('../assets/js/hpss-spectrogram-separator.js');

test('HPSS conserves Wiener soft masks (Mh + Mp = 1) and separates harmonic vs percussive', () => {
  const T = 9;
  const F = 9;
  const spec = Array.from({ length: T }, () => new Float64Array(F));
  for (let t = 0; t < T; t++) spec[t][2] = 1.0; // Horizontal harmonic line
  for (let f = 0; f < F; f++) spec[6][f] = 1.0; // Vertical percussive impulse

  const { Mh, Mp, H, P } = separateHPSS(spec, 2, 2);
  for (let t = 0; t < T; t++) {
    for (let f = 0; f < F; f++) {
      assert.ok(Math.abs(Mh[t][f] + Mp[t][f] - 1.0) < 1e-6);
    }
  }
  assert.ok(H[2][2] > P[2][2]);
  assert.ok(P[6][6] > H[6][6]);
});
