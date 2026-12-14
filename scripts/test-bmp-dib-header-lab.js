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

test('bmp-dib-header-lab exposes modal UI helpers and contains zero emojis', () => {
  const m = require('../assets/js/bmp-dib-header-lab.js');
  assert.equal(typeof m.openModal, 'function');
  assert.equal(typeof m.closeModal, 'function');
  const f = require('node:fs');
  const p = require('node:path');
  const rx = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  assert.equal(rx.test(f.readFileSync(p.join(__dirname, '../assets/js/bmp-dib-header-lab.js'), 'utf8')), false);
  assert.equal(rx.test(f.readFileSync(p.join(__dirname, '../assets/css/bmp-dib-header-lab.css'), 'utf8')), false);
});
