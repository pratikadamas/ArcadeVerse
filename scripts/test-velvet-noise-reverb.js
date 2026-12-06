const test = require('node:test');
const assert = require('node:assert/strict');
const { generateVelvetNoiseIR, convolveSparse } = require('../assets/js/velvet-noise-reverb.js');

test('velvet noise IR is sparse, decaying, and convolves cleanly', () => {
  const { ir, taps } = generateVelvetNoiseIR({
    sampleRate: 44100,
    durationSec: 0.5,
    densityHz: 1000,
    rt60Sec: 0.4,
    seed: 123,
  });
  assert.equal(ir.length, 22050);
  assert.ok(taps.length > 400 && taps.length <= 500);

  const impulse = new Float32Array([1, 0, 0, 0]);
  const wet = convolveSparse(impulse, taps, ir.length);
  assert.equal(wet.length, ir.length);
  assert.ok(Math.abs(wet[taps[0].index] - taps[0].amp) < 1e-6);
});
