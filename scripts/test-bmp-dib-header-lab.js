const test = require('node:test');
const assert = require('node:assert/strict');
const bmp = require('../assets/js/bmp-dib-header-lab.js');

test('BMP parser verifies 4-byte scanline stride, top-down negative height, and 24/32bpp', () => {
  assert.equal(bmp.computeScanlineStride(24, 3), 12);
  assert.equal(bmp.computeScanlineStride(32, 3), 12);
  const b24 = bmp.createMinimalBmp(3, 4, 24, false);
  const h24 = bmp.parseBmpHeader(b24);
  assert.equal(h24.width, 3);
  assert.equal(h24.height, 4);
  assert.equal(h24.topDown, false);
  assert.equal(h24.stride, 12);

  const b32 = bmp.createMinimalBmp(4, 4, 32, true);
  const h32 = bmp.parseBmpHeader(b32);
  assert.equal(h32.topDown, true);
  assert.equal(h32.bpp, 32);
});
