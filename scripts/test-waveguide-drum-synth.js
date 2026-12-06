const test = require('node:test');
const assert = require('node:assert/strict');
const { createDrumMesh } = require('../assets/js/waveguide-drum-synth.js');

test('waveguide drum mesh propagates and decays stably', () => {
  const mesh = createDrumMesh(17, 17, 0.995, 0.24);
  const samples = mesh.synthesize(256, 8, 8);
  assert.equal(samples.length, 256);
  let maxAmp = 0;
  for (let i = 0; i < samples.length; i++) {
    assert.ok(Number.isFinite(samples[i]));
    maxAmp = Math.max(maxAmp, Math.abs(samples[i]));
  }
  assert.ok(maxAmp > 0.1 && maxAmp <= 2.0);
});
