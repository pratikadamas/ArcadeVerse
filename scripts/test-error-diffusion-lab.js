const test = require('node:test');
const assert = require('node:assert/strict');
const Dither = require('../assets/js/error-diffusion-lab.js');

test('Floyd-Steinberg and Stucki kernels conserve 100% error weight and output 0/255', () => {
  const fsSum = Dither.KERNELS.floydSteinberg.reduce((s, e) => s + e[2], 0);
  const stSum = Dither.KERNELS.stucki.reduce((s, e) => s + e[2], 0);
  assert.ok(Math.abs(fsSum - 1.0) < 1e-12);
  assert.ok(Math.abs(stSum - 1.0) < 1e-12);

  const gray = new Uint8Array(64).fill(120);
  const out = Dither.ditherGrayscale(gray, 8, 8, 'floydSteinberg');
  for (let i = 0; i < out.length; i++) {
    assert.ok(out[i] === 0 || out[i] === 255);
  }
});
