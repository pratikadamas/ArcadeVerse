const test = require('node:test');
const assert = require('node:assert/strict');
const SHA = require('../assets/js/sha256-round-debugger.js');

test('NIST FIPS 180-4 SHA-256 test vectors ("", "abc") and 64-round trace', () => {
  const empty = SHA.sha256WithTrace('');
  assert.equal(empty.hex, 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  assert.equal(empty.rounds.length, 64);

  const abc = SHA.sha256WithTrace('abc');
  assert.equal(abc.hex, 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
});

test('RFC 4231 HMAC-SHA256 test vector', () => {
  const mac = SHA.hmacSha256('Jefe', 'what do ya want for nothing?');
  assert.equal(mac, '5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843');
});
