const test = require('node:test');
const assert = require('node:assert/strict');
const { designHalfbandFIR, naiveDecimate, polyphaseDecimate } = require('../assets/js/polyphase-multirate-src.js');

test('Polyphase decimator matches naive filter-then-downsample and halfband has even-zero symmetry', () => {
  const h = designHalfbandFIR(4);
  const mid = (h.length - 1) / 2;
  assert.equal(h[mid], 0.5);
  for (let n = -8; n <= 8; n += 2) {
    if (n !== 0) assert.equal(h[mid + n], 0);
  }

  const signal = Array.from({ length: 64 }, (_, i) => Math.sin(i * 0.3) + 0.5 * Math.cos(i * 0.7));
  const naive = naiveDecimate(signal, h, 4);
  const poly = polyphaseDecimate(signal, h, 4);
  assert.equal(poly.length, naive.length);
  for (let i = 0; i < naive.length; i++) {
    assert.ok(Math.abs(poly[i] - naive[i]) < 1e-12);
  }
});
