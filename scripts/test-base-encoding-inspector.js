const test = require('node:test');
const assert = require('node:assert/strict');
const Base = require('../assets/js/base-encoding-inspector.js');

test('RFC 4648 Base64/Base32 test vectors and Bech32 error detection', () => {
  const foobar = new TextEncoder().encode('foobar');
  assert.equal(Base.encodeBase64(foobar), 'Zm9vYmFy');
  assert.equal(Base.encodeBase32(foobar), 'MZXW6YTBOI======');

  const b32 = Base.encodeBech32('bc', [0, 14, 20, 15, 7]);
  assert.equal(Base.verifyBech32(b32), true);
  // Flip one character to verify BCH error detection
  const corrupted = b32.slice(0, -1) + (b32.slice(-1) === 'q' ? 'p' : 'q');
  assert.equal(Base.verifyBech32(corrupted), false);
});
