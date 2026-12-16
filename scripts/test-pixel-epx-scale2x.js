const test = require('node:test');
const assert = require('node:assert/strict');
const { scale2x } = require('../assets/js/pixel-epx-scale2x.js');

test('EPX Scale2x produces exact 2W x 2H output, preserves flat regions, and smooths diagonals', () => {
  const w = 4;
  const h = 4;
  const src = new Uint32Array(w * h);
  src[1 * w + 1] = 1;
  src[2 * w + 2] = 1;
  src[1 * w + 2] = 1;

  const out = scale2x(src, w, h);
  assert.equal(out.length, (w * 2) * (h * 2));
  // Flat 0 region at (0, 0) stays 0
  assert.equal(out[0], 0);
  // Diagonal corner smoothing at (1, 2) -> top-right subpixel becomes 1
  assert.equal(out[(2 * 2) * (w * 2) + (1 * 2 + 1)], 1);
});
