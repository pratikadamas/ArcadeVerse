'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { BrassWaveguide } = require('../assets/js/brass-waveguide-synth.js');

describe('BrassWaveguide — energy stability & valve pitch ratios', () => {
  it('maintains bounded waveguide pressure |p| <= 2.0 over 2000 steps', () => {
    const wg = new BrassWaveguide(64, 48000);
    for (let i = 0; i < 2000; i++) {
      const p = wg.step(0.6);
      assert.ok(Number.isFinite(p) && Math.abs(p) <= 2.0);
    }
  });

  it('computes exact valve-length pitch ratios (e.g. 2nd valve = 1 semitone)', () => {
    const r = BrassWaveguide.valvePitchRatio(100, 5.9463);
    assert.ok(Math.abs(r - Math.pow(2, -1 / 12)) < 1e-4);
  });
});
