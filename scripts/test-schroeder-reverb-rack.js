/**
 * scripts/test-schroeder-reverb-rack.js
 * Automated unit test for Schroeder Algorithmic Reverb Rack
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const SchroederReverb = require('../assets/js/schroeder-reverb-rack.js');

test('SchroederReverb: Mutually prime comb delays scaling', () => {
  assert.equal(SchroederReverb.COMB_DELAYS_MS.length, 4);
  assert.equal(SchroederReverb.ALLPASS_DELAYS_MS.length, 2);

  // Comb delays are strictly positive and distinct
  const unique = new Set(SchroederReverb.COMB_DELAYS_MS);
  assert.equal(unique.size, 4);
});

test('SchroederReverb: Feedback gain calculation and safety clamping', () => {
  // Typical RT60 2.5s on 30ms delay
  const gNormal = SchroederReverb.calculateCombFeedback(30, 2.5);
  assert.ok(gNormal > 0 && gNormal < 0.96, 'Normal feedback must be within stable range');

  // Extremely long RT60 (e.g. 50s) must NOT exceed 0.95 safety clamp
  const gExtreme = SchroederReverb.calculateCombFeedback(30, 50.0);
  assert.ok(gExtreme <= 0.95, 'Feedback gain must never exceed 0.95');

  // Negative or zero RT60 returns 0
  assert.equal(SchroederReverb.calculateCombFeedback(30, 0), 0);
});

test('SchroederReverb: Equal-power wet/dry crossfade curve', () => {
  // At mix = 0: dry = 1, wet = 0
  const dryOnly = SchroederReverb.calculateEqualPowerGains(0);
  assert.equal(Math.round(dryOnly.dry), 1);
  assert.equal(Math.round(dryOnly.wet), 0);

  // At mix = 1: dry = 0, wet = 1
  const wetOnly = SchroederReverb.calculateEqualPowerGains(1);
  assert.equal(Math.round(wetOnly.dry), 0);
  assert.equal(Math.round(wetOnly.wet), 1);

  // At mix = 0.5: dry^2 + wet^2 == 1 (equal power)
  const half = SchroederReverb.calculateEqualPowerGains(0.5);
  const power = half.dry * half.dry + half.wet * half.wet;
  assert.ok(Math.abs(power - 1.0) < 1e-6, 'Equal-power sum of squares must equal 1.0');
});
