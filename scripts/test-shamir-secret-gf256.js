const test = require('node:test');
const assert = require('node:assert/strict');
const { splitSecret, reconstructSecret } = require('../assets/js/shamir-secret-gf256.js');

test('Shamir GF(256) recovers exact secret from any k-subset', () => {
  const secret = new Uint8Array([0x41, 0x52, 0x43, 0x41, 0x44, 0x45]);
  const shares = splitSecret(secret, 3, 5, 99);
  assert.deepEqual(reconstructSecret([shares[0], shares[2], shares[4]]), secret);
  assert.deepEqual(reconstructSecret([shares[1], shares[3], shares[4]]), secret);
});
