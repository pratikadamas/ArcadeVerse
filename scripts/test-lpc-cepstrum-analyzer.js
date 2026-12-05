'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { levinsonDurbin } = require('../assets/js/lpc-cepstrum-analyzer.js');

describe('Levinson-Durbin LPC — stability & AR(2) recovery', () => {
  it('produces reflection coefficients |k_i| < 1 and recovers AR(2) resonance', () => {
    const N = 256;
    const x = new Float64Array(N);
    // AR(2): x[n] = 1.4*x[n-1] - 0.7*x[n-2] + impulse/excitation
    for (let n = 0; n < N; n++) {
      const exc = (n % 20 === 0) ? 1.0 : 0.0;
      const x1 = n >= 1 ? x[n - 1] : 0;
      const x2 = n >= 2 ? x[n - 2] : 0;
      x[n] = 1.4 * x1 - 0.7 * x2 + exc;
    }
    const { a, k } = levinsonDurbin(x, 4);
    for (const ki of k) assert.ok(Math.abs(ki) < 1.0);
    assert.ok(Math.abs(a[1] - (-1.4)) < 0.15);
    assert.ok(Math.abs(a[2] - 0.7) < 0.15);
  });
});
