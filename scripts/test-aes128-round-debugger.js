const test = require('node:test');
const assert = require('node:assert');
const { AES128, HexUtils, SBOX, INV_SBOX, gfMultiply } = require('../assets/js/aes128-round-debugger.js');

test('Galois Field arithmetic satisfies GF(2^8) properties', () => {
  // Test xtime multiplication by 2
  assert.strictEqual(gfMultiply(0x57, 0x02), 0xae);
  assert.strictEqual(gfMultiply(0xae, 0x02), 0x47); // 0xae << 1 = 0x15c ^ 0x11b = 0x47

  // Test SBOX and INV_SBOX inversion
  for (let i = 0; i < 256; i++) {
    const s = SBOX[i];
    assert.strictEqual(INV_SBOX[s], i);
  }
});

test('NIST FIPS-197 Appendix B Known-Answer Test Vector encryption', () => {
  // NIST FIPS-197 Appendix B vector:
  // Key: 2b 7e 15 16 28 ae d2 a6 ab f7 15 88 09 cf 4f 3c
  // Plaintext: 32 43 f6 a8 88 5a 30 8d 31 31 98 a2 e0 37 07 34
  // Ciphertext: 39 25 84 1d 02 dc 09 fb dc 11 85 97 19 6a 0b 32
  const keyHex = '2b7e151628aed2a6abf7158809cf4f3c';
  const ptHex  = '3243f6a8885a308d313198a2e0370734';
  const expectedCt = '3925841d02dc09fbdc118597196a0b32';

  const aes = new AES128();
  const res = aes.encryptWithTrace(HexUtils.hexToBytes(ptHex), HexUtils.hexToBytes(keyHex));
  const actualCt = HexUtils.bytesToHex(res.ciphertext);

  assert.strictEqual(actualCt.toLowerCase(), expectedCt.toLowerCase());
});

test('NIST FIPS-197 Decryption round-trip recovers original plaintext', () => {
  const keyHex = '2b7e151628aed2a6abf7158809cf4f3c';
  const ctHex  = '3925841d02dc09fbdc118597196a0b32';
  const expectedPt = '3243f6a8885a308d313198a2e0370734';

  const aes = new AES128();
  const decrypted = aes.decrypt(HexUtils.hexToBytes(ctHex), HexUtils.hexToBytes(keyHex));
  const actualPt = HexUtils.bytesToHex(decrypted);

  assert.strictEqual(actualPt.toLowerCase(), expectedPt.toLowerCase());
});

test('Key expansion schedule produces 11 round keys matching NIST specification', () => {
  const keyHex = '2b7e151628aed2a6abf7158809cf4f3c';
  const aes = new AES128();
  const schedule = aes.expandKey(HexUtils.hexToBytes(keyHex));

  assert.strictEqual(schedule.length, 11);
  // Round 1 key: a0 fa fe 17 88 54 2c b1 23 a3 39 39 2a 6c 76 05
  const r1Hex = HexUtils.bytesToHex(schedule[1]);
  assert.strictEqual(r1Hex.toLowerCase(), 'a0fafe1788542cb123a339392a6c7605');

  // Round 10 key: d0 14 f9 a8 c9 ee 25 89 e1 3f 0c c8 b6 63 0c a6
  const r10Hex = HexUtils.bytesToHex(schedule[10]);
  assert.strictEqual(r10Hex.toLowerCase(), 'd014f9a8c9ee2589e13f0cc8b6630ca6');
});

test('Avalanche Effect flips ~50% of bits after full rounds when 1 bit is flipped', () => {
  const keyBytes = HexUtils.hexToBytes('2b7e151628aed2a6abf7158809cf4f3c');
  const ptBytes1 = HexUtils.hexToBytes('3243f6a8885a308d313198a2e0370734');
  const ptBytes2 = new Uint8Array(ptBytes1);
  ptBytes2[0] ^= 1; // Flip exactly 1 bit in plaintext

  const aes = new AES128();
  const res1 = aes.encryptWithTrace(ptBytes1, keyBytes);
  const res2 = aes.encryptWithTrace(ptBytes2, keyBytes);

  const ctState1 = AES128.bytesToState(res1.ciphertext);
  const ctState2 = AES128.bytesToState(res2.ciphertext);

  const hamming = AES128.hammingDistance(ctState1, ctState2);
  // Healthy cipher exhibits ~40-60% bit differences
  assert.strictEqual(hamming.diffBits >= 40 && hamming.diffBits <= 88, true);
});
