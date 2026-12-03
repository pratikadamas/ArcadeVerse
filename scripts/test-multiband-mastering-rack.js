/**
 * test-multiband-mastering-rack.js
 * Unit tests for Multi-Band Crossover Compressor, Limiter & Analog Soft-Clipper.
 */

const test = require('node:test');
const assert = require('node:assert');
const {
  MultibandMasteringRack,
  computeCompressionDb,
  computeGainReductionDb,
  tanhSoftClip,
  generateTanhCurve,
  validateCrossoverOrdering
} = require('../assets/js/multiband-mastering-rack.js');

test('Crossover frequency ordering guard validation', () => {
  assert.strictEqual(validateCrossoverOrdering(250, 3500), true);
  assert.strictEqual(validateCrossoverOrdering(100, 1000), true);
  // Invalid: low >= high
  assert.strictEqual(validateCrossoverOrdering(3500, 250), false);
  assert.strictEqual(validateCrossoverOrdering(1000, 1000), false);
  // Invalid: out of audible spectrum
  assert.strictEqual(validateCrossoverOrdering(10, 5000), false);
  assert.strictEqual(validateCrossoverOrdering(500, 25000), false);
  // Non-number arguments
  assert.strictEqual(validateCrossoverOrdering('low', 3000), false);
});

test('Soft-knee compression dB attenuation math', () => {
  const threshold = -20;
  const ratio = 4;
  const knee = 6;

  // Well below knee: 1:1 linear response
  const inDb1 = -30;
  const outDb1 = computeCompressionDb(inDb1, threshold, ratio, knee);
  assert.ok(Math.abs(outDb1 - inDb1) < 0.001, 'Below knee input should pass 1:1 unattenuated');
  assert.strictEqual(computeGainReductionDb(inDb1, threshold, ratio, knee), 0);

  // Well above knee: exactly compressed by ratio
  // Input = 0 dBFS -> 20 dB above threshold. Gain reduction = 20 - (20/4) = 15 dB. Out = -5 dBFS.
  const inDb2 = 0;
  const outDb2 = computeCompressionDb(inDb2, threshold, ratio, knee);
  const expectedOutDb2 = threshold + (0 - threshold) / ratio; // -20 + 5 = -15
  assert.ok(Math.abs(outDb2 - expectedOutDb2) < 0.01, 'Above knee should follow exact compression ratio');
  assert.ok(Math.abs(computeGainReductionDb(inDb2, threshold, ratio, knee) - 15) < 0.01);

  // Inside knee zone: smooth transition
  const inDbKnee = threshold; // -20
  const outDbKnee = computeCompressionDb(inDbKnee, threshold, ratio, knee);
  assert.ok(outDbKnee < inDbKnee, 'In knee zone, output should start compressing smoothly');
  assert.ok(outDbKnee < outDb2, 'At -20 dB, output should be less than output at 0 dB');
  assert.ok(outDbKnee > inDb1, 'Output at -20 dB should be higher than output at -30 dB');
});

test('Tanh analog soft-clipper bounded output [-1, 1]', () => {
  // Extreme high drive and high amplitude inputs must never exceed [-1, 1]
  const extremeInputs = [-100, -10, -2, -1, 0, 1, 2, 10, 100];
  for (const x of extremeInputs) {
    const y = tanhSoftClip(x, 2.5);
    assert.ok(y >= -1.0 && y <= 1.0, `Output ${y} for input ${x} must be strictly bounded in [-1, 1]`);
  }

  // Symmetry check: f(-x) == -f(x)
  assert.ok(Math.abs(tanhSoftClip(0.5, 1.0) + tanhSoftClip(-0.5, 1.0)) < 0.0001);

  // Generated WaveShaper curve bounds
  const curve = generateTanhCurve(1024, 1.5);
  assert.strictEqual(curve.length, 1024);
  for (let i = 0; i < curve.length; i++) {
    assert.ok(curve[i] >= -1.0 && curve[i] <= 1.0, `Curve sample ${curve[i]} must be in [-1, 1]`);
  }
});

test('MultibandMasteringRack parameter management and test audio generation', () => {
  const rack = new MultibandMasteringRack({ lowMidHz: 200, midHighHz: 4000 });
  assert.strictEqual(rack.lowMidHz, 200);
  assert.strictEqual(rack.midHighHz, 4000);

  // Parameter updates
  rack.setBandParam('low', 'threshold', -30);
  assert.strictEqual(rack.bands.low.threshold, -30);

  rack.setBandSolo('mid', true);
  assert.strictEqual(rack.bands.mid.solo, true);

  // Multi-genre test loop buffer verification
  const testPcm = rack.createMultiGenreTestAudioBuffer(1.0);
  assert.strictEqual(testPcm.length, 44100);
  let maxAmp = 0;
  for (let i = 0; i < testPcm.length; i++) {
    const a = Math.abs(testPcm[i]);
    if (a > maxAmp) maxAmp = a;
  }
  assert.ok(maxAmp > 0.2, 'Test audio loop should have healthy amplitude');
  assert.ok(maxAmp <= 1.0, 'Test audio loop should not clip');
});
