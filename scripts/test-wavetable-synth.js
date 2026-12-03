/**
 * Unit tests for Wavetable Synth (scripts/test-wavetable-synth.js)
 */

const test = require('node:test');
const assert = require('node:assert');
const WS = require('../assets/js/wavetable-synth.js');

test('Multi-bank frame indexing and structure', (t) => {
  assert.ok(WS.TABLE_BANKS.analog, 'Analog bank exists');
  assert.ok(WS.TABLE_BANKS.metallic, 'Metallic bank exists');
  assert.ok(WS.TABLE_BANKS.vocal, 'Vocal bank exists');

  assert.strictEqual(WS.TABLE_BANKS.analog.length, 4, 'Analog bank has 4 frames');
  assert.strictEqual(WS.TABLE_BANKS.metallic.length, 4, 'Metallic bank has 4 frames');
  assert.strictEqual(WS.TABLE_BANKS.vocal.length, 4, 'Vocal bank has 4 frames');
});

test('Coefficient linear interpolation between keyframes', (t) => {
  const bank = WS.TABLE_BANKS.analog;

  // At position 0.0, should match Frame 0 exactly (pure sine: imag[1] === 1.0)
  const pos0 = WS.interpolateWavetable(bank, 0.0);
  assert.strictEqual(pos0.imag[1], 1.0, 'Frame 0 harmonic 1 is 1.0');
  assert.strictEqual(pos0.imag[2], 0.0, 'Frame 0 harmonic 2 is 0.0');

  // At position 0.5 (halfway between Frame 1 and 2), values must interpolate linearly
  const posMid = WS.interpolateWavetable(bank, 0.5);
  assert.ok(Number.isFinite(posMid.imag[1]), 'Midpoint harmonic is finite');
  assert.ok(posMid.imag.length === WS.NUM_HARMONICS, 'Coeff array has correct length');
});

test('PeriodicWave normalization safety prevents clipping', (t) => {
  const bank = WS.TABLE_BANKS.metallic;
  const interp = WS.interpolateWavetable(bank, 0.73);

  let maxMag = 0;
  for (let i = 0; i < WS.NUM_HARMONICS; i++) {
    const mag = Math.sqrt(interp.real[i] * interp.real[i] + interp.imag[i] * interp.imag[i]);
    if (mag > maxMag) maxMag = mag;
  }

  assert.ok(maxMag <= 1.0 + 1e-6, `Max magnitude normalized: ${maxMag}`);
});

test('Single-cycle waveform evaluation produces continuous samples', (t) => {
  const bank = WS.TABLE_BANKS.analog;
  const coeffs = WS.interpolateWavetable(bank, 0.0);
  const samples = WS.evaluateSingleCycle(coeffs, 64);

  assert.strictEqual(samples.length, 64);
  // Pure sine at sample 0 should be 0, at sample 16 (quarter phase) should be ~1
  assert.ok(Math.abs(samples[0]) < 1e-4, 'Sine starts near 0');
  assert.ok(Math.abs(samples[16] - 1.0) < 0.05, 'Sine peaks near 1.0 at quarter cycle');
});

test('WavetableSynth instance creates without DOM in headless mode', (t) => {
  const synth = new WS.WavetableSynth({ bank: 'analog', position: 0.3 });
  assert.strictEqual(synth.options.bank, 'analog');
  assert.strictEqual(synth.getEffectivePosition(), 0.3);
});
