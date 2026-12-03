'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const {
  FM_ALGORITHMS,
  ADSREnvelope,
  FM4OpMatrix,
  estimateFMSidebandSpread
} = require('../assets/js/fm-4op-matrix.js');

describe('FM_ALGORITHMS — topology validation', () => {
  it('defines 8 algorithms with valid carrier indices', () => {
    assert.strictEqual(FM_ALGORITHMS.length, 8);
    for (const alg of FM_ALGORITHMS) {
      assert.ok(alg.carriers.length >= 1);
      for (const c of alg.carriers) {
        assert.ok(c >= 0 && c < 4);
      }
    }
  });
});

describe('estimateFMSidebandSpread — Bessel-style sideband energy spread', () => {
  it('higher modulation index produces wider bandwidth', () => {
    const low = estimateFMSidebandSpread(440, 0.5);
    const high = estimateFMSidebandSpread(440, 4.5);
    assert.ok(high.activeSidebands > low.activeSidebands);
    assert.ok(high.bandwidthHz > low.bandwidthHz);
  });
});

describe('ADSREnvelope — segment clamping', () => {
  it('always stays clamped in [0, 1]', () => {
    const env = new ADSREnvelope(0.1, 0.2, 0.5, 0.3);
    for (let t = -0.1; t <= 1.2; t += 0.05) {
      const v = env.evaluate(t, 0.6);
      assert.ok(v >= 0 && v <= 1, `ADSR out of [0,1] at t=${t}: ${v}`);
    }
    assert.strictEqual(env.evaluate(1.0, 0.6), 0);
  });
});

describe('FM4OpMatrix — preset loading', () => {
  it('loads Tubular Bell preset cleanly', () => {
    const fm = new FM4OpMatrix();
    fm.loadPreset('Tubular Bell');
    assert.strictEqual(fm.algIndex, 2);
    assert.strictEqual(fm.ops[1].ratio, 3.5);
  });
});
