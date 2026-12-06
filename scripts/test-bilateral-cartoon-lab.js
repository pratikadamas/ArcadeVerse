const test = require('node:test');
const assert = require('node:assert/strict');
const Bilateral = require('../assets/js/bilateral-cartoon-lab.js');

test('Bilateral filter preserves flat regions and sharp step edges', () => {
  const w = 16;
  const h = 16;
  const src = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const v = x < 8 ? 20 : 230;
      src[i] = v;
      src[i + 1] = v;
      src[i + 2] = v;
      src[i + 3] = 255;
    }
  }
  const out = Bilateral.bilateralFilter(src, w, h, 3.0, 15.0, 2);
  assert.equal(out[(8 * w + 7) * 4], 20, 'Left side of sharp step edge should stay 20');
  assert.equal(out[(8 * w + 8) * 4], 230, 'Right side of sharp step edge should stay 230');
});
