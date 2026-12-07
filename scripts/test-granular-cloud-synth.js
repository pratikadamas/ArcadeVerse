const test = require('node:test');
const assert = require('node:assert/strict');
const { hannWindow, synthesizeGranularCloud } = require('../assets/js/granular-cloud-synth.js');

test('granular cloud synth produces non-zero windowed output', () => {
  assert.ok(Math.abs(hannWindow(0, 64)) < 1e-6);
  assert.ok(Math.abs(hannWindow(32, 65) - 1) < 1e-6);

  const src = new Float32Array(11025);
  for (let i = 0; i < src.length; i++) {
    src[i] = Math.sin((2 * Math.PI * 330 * i) / 44100);
  }
  const out = synthesizeGranularCloud(src, {
    sampleRate: 44100,
    grainMs: 40,
    densityHz: 40,
    freeze: true,
    outDurationSec: 0.25,
  });
  assert.equal(out.length, 11025);
  let rms = 0;
  for (let i = 0; i < out.length; i++) rms += out[i] * out[i];
  assert.ok(Math.sqrt(rms / out.length) > 0.05);
});
