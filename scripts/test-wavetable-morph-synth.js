'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const {
  WavetableBank,
  NUM_PARTIALS,
  NUM_FRAMES,
  TABLE_SIZE
} = require('../assets/js/wavetable-morph-synth.js');

describe('WavetableBank — Fourier partial interpolation', () => {
  it('initializes 4 frames with 32 partials each', () => {
    const bank = new WavetableBank();
    assert.strictEqual(bank.frames.length, NUM_FRAMES);
    assert.strictEqual(bank.frames[0].length, NUM_PARTIALS);
  });

  it('interpolates midpoint between frame 0 and frame 1', () => {
    const bank = new WavetableBank();
    bank.frames[0].fill(0);
    bank.frames[1].fill(0);
    bank.setPartial(0, 0, 1.0);
    bank.setPartial(1, 0, 0.0);
    // t = 1/6 is halfway between frame 0 and frame 1 (when numFrames = 4)
    const p = bank.interpolatePartials(1 / 6);
    assert.ok(Math.abs(p[0] - 0.5) < 1e-4);
  });
});

describe('WavetableBank — RMS normalization & phase continuity', () => {
  it('normalizes synthesized cycle within [-1, 1] and non-zero RMS', () => {
    const bank = new WavetableBank();
    const partials = bank.interpolatePartials(0);
    const wave = bank.synthesizeCycle(partials, TABLE_SIZE);
    assert.strictEqual(wave.length, TABLE_SIZE);

    let sq = 0;
    for (let i = 0; i < wave.length; i++) {
      assert.ok(wave[i] >= -1 && wave[i] <= 1, 'sample out of [-1, 1] bounds');
      sq += wave[i] * wave[i];
    }
    const rms = Math.sqrt(sq / wave.length);
    assert.ok(Math.abs(rms - 0.5) < 0.05, `expected RMS ~0.5, got ${rms}`);
  });

  it('has phase continuity at cycle boundary (sample 0 == 0 for sine partials)', () => {
    const bank = new WavetableBank();
    const partials = bank.interpolatePartials(0.5);
    const wave = bank.synthesizeCycle(partials, TABLE_SIZE);
    assert.ok(Math.abs(wave[0]) < 1e-5, 'sine series at phase 0 should be 0');
  });
});
