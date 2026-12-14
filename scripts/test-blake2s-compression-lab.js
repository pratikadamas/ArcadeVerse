const test = require('node:test');
const assert = require('node:assert/strict');
const b2 = require('../assets/js/blake2s-compression-lab.js');

test('RFC 7693 BLAKE2s known-answer digests for empty and abc inputs', () => {
  assert.equal(
    b2.blake2sHex(Buffer.from(''), 32),
    '69217a3079908094e11121d042354a7c1f55b6482ca1a51e1b250dfd1ed0eef9'
  );
  assert.equal(
    b2.blake2sHex(Buffer.from('abc'), 32),
    '508c5e8c327c14e2e1a72ba34eeb452f37458b209ed63a294d999b4c86675982'
  );
});
