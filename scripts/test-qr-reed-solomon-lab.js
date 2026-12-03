'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { gfMul, rsEncode, QRMatrixEncoder } = require('../assets/js/qr-reed-solomon-lab.js');

describe('QR Reed-Solomon & Matrix', () => {
  it('GF(256) multiplication satisfies identity and zero', () => {
    assert.strictEqual(gfMul(0, 42), 0);
    assert.strictEqual(gfMul(1, 137), 137);
  });

  it('rsEncode produces exact ECC codeword length', () => {
    const { data, ecc } = QRMatrixEncoder.encodeByteMode('ArcadeVerse', 19, 7);
    assert.strictEqual(data.length, 19);
    assert.strictEqual(ecc.length, 7);
    assert.strictEqual(rsEncode(data, 7).length, 7);
  });

  it('places 7x7 finder patterns at 3 corners of Version 1 (21x21)', () => {
    const m = QRMatrixEncoder.createMatrix(1);
    assert.strictEqual(m.length, 21);
    assert.strictEqual(m[0][0], 1);
    assert.strictEqual(m[3][3], 1);
    assert.strictEqual(m[0][20], 1);
    assert.strictEqual(m[20][0], 1);
  });
});
