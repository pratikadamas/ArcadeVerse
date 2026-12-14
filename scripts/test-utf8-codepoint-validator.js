const test = require('node:test');
const assert = require('node:assert/strict');
const utf8 = require('../assets/js/utf8-codepoint-validator.js');

test('RFC 3629 UTF-8 validator rejects overlong and surrogate sequences and decodes valid planes', () => {
  const valid = utf8.decodeUtf8([0x41, 0xe2, 0x82, 0xac, 0xf0, 0x9f, 0x9a, 0x80]);
  assert.equal(valid.valid, true);
  assert.deepEqual(valid.codepoints, [0x41, 0x20ac, 0x1f680]);

  const overlong = utf8.decodeUtf8([0xc0, 0xaf]);
  assert.equal(overlong.valid, false);

  const surrogate = utf8.decodeUtf8([0xed, 0xa0, 0x80]);
  assert.equal(surrogate.valid, false);
});
