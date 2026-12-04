'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { TapeSaturationDSP } = require('../assets/js/tape-saturation-lab.js');

describe('TapeSaturationDSP — bounded saturation, odd symmetry & delay bounds', () => {
  it('saturates within [-1, 1] with odd-harmonic symmetry f(-x) == -f(x)', () => {
    const dsp = new TapeSaturationDSP(3.5);
    for (const x of [0.1, 0.5, 1.0, 2.5]) {
      const pos = dsp.saturate(x);
      const neg = dsp.saturate(-x);
      assert.ok(pos >= -1 && pos <= 1);
      assert.ok(Math.abs(pos + neg) < 1e-9);
    }
  });

  it('keeps wow/flutter delay non-negative and bounded', () => {
    const dsp = new TapeSaturationDSP(2.0, 1.5, 0.5, 48000);
    const maxSamples = ((2 * (1.5 + 0.5)) * 0.001) * 48000;
    for (let t = 0; t < 2.0; t += 0.05) {
      const d = dsp.wowFlutterDelaySamples(t);
      assert.ok(d >= 0 && d <= maxSamples + 1e-6);
    }
  });
});
