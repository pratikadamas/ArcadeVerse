'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { crc32, adler32, hammingEncode, hammingDecodeAndCorrect } = require('../assets/js/hamming-crc-lab.js');

describe('CRC32, Adler-32 & Hamming(7,4)', () => {
  it('computes standard IEEE 802.3 CRC32 for "123456789" == 0xCBF43926', () => {
    assert.strictEqual(crc32('123456789'), 0xcbf43926);
    assert.strictEqual(adler32('Wikipedia'), 0x11e60398);
  });

  it('Hamming(7,4) detects and repairs any single-bit flip across all 7 positions', () => {
    const data = [1, 0, 1, 1];
    const cw = hammingEncode(data);
    for (let pos = 0; pos < 7; pos++) {
      const corrupted = cw.slice();
      corrupted[pos] ^= 1;
      const res = hammingDecodeAndCorrect(corrupted);
      assert.strictEqual(res.syndrome, pos + 1);
      assert.deepStrictEqual(res.corrected, cw);
      assert.deepStrictEqual(res.data, data);
    }
  });
});
