/**
 * scripts/test-shepard-tone.js
 * Automated unit tests for Shepard Tone & Perpetual Pitch Synthesizer
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const ShepardTone = require('../assets/js/shepard-tone.js');

test('ShepardTone: Gaussian bell symmetry and envelope bounds', () => {
  // Peak should be at center (0.5)
  const peak = ShepardTone.calculateGaussianGain(0.5, 0.5, 0.18);
  assert.equal(peak, 1.0);

  // Equal distance from center should have identical gain
  const left = ShepardTone.calculateGaussianGain(0.3, 0.5, 0.18);
  const right = ShepardTone.calculateGaussianGain(0.7, 0.5, 0.18);
  assert.ok(Math.abs(left - right) < 1e-10, 'Gaussian envelope must be symmetric around center');

  // Boundaries (0.0 and 1.0) must have near-zero gain
  const boundary0 = ShepardTone.calculateGaussianGain(0.0, 0.5, 0.18);
  const boundary1 = ShepardTone.calculateGaussianGain(1.0, 0.5, 0.18);
  assert.ok(boundary0 < 0.05, 'Boundary 0 gain must be near zero to prevent clicks');
  assert.ok(boundary1 < 0.05, 'Boundary 1 gain must be near zero to prevent clicks');
});

test('ShepardTone: Frequency exponential log-spacing calculation', () => {
  const minF = 100;
  const maxF = 1600; // 4 octaves
  assert.equal(ShepardTone.calculateFrequency(0.0, minF, maxF), 100);
  assert.equal(ShepardTone.calculateFrequency(1.0, minF, maxF), 1600);
  // Center should be geometric mean sqrt(100 * 1600) = 400
  const centerF = ShepardTone.calculateFrequency(0.5, minF, maxF);
  assert.ok(Math.abs(centerF - 400) < 0.001);
});

test('ShepardTone: Normalized gain RMS limits preventing clipping', () => {
  const positions = [0.1, 0.3, 0.5, 0.7, 0.9];
  const gains = ShepardTone.calculateNormalizedGains(positions, 0.5, 0.18);
  assert.equal(gains.length, 5);

  // Sum of squares (RMS) should stay bounded
  const sumSquares = gains.reduce((acc, g) => acc + g * g, 0);
  const rms = Math.sqrt(sumSquares);
  assert.ok(rms <= 0.75, 'RMS should be normalized <= 0.75');
});

test('ShepardTone: Phase wrap-around and continuous evolution', () => {
  const synth = new ShepardTone.ShepardToneSynthesizer({
    speed: 0.1,
    direction: 'ascending'
  });

  // Step 5 seconds => 0.5 cycles
  synth.update(5.0);
  assert.ok(Math.abs(synth.phase - 0.5) < 0.01);

  // Step another 6 seconds => 0.6 cycles => wraps to 0.1
  synth.update(6.0);
  assert.ok(Math.abs(synth.phase - 0.1) < 0.01);

  // Descending wrap-around
  synth.setDirection('descending');
  synth.update(2.0); // 0.1 - 0.2 = -0.1 => 0.9
  assert.ok(Math.abs(synth.phase - 0.9) < 0.01);
});
