const test = require('node:test');
const assert = require('node:assert/strict');
const { encodeAscii85, decodeAscii85 } = require('../assets/js/ascii85-base85-lab.js');

test('Ascii85 roundtrips arbitrary binary lengths 0..33, handles z shortcut, and rejects malformed chars', () => {
  for (let len = 0; len <= 33; len++) {
    const buf = new Uint8Array(len);
    for (let i = 0; i < len; i++) buf[i] = (i * 37) & 0xff;
    const enc = encodeAscii85(buf);
    const dec = decodeAscii85(enc);
    assert.deepEqual(dec, buf);
  }
  assert.equal(encodeAscii85(new Uint8Array([0, 0, 0, 0])), '<~z~>');
  assert.deepEqual(decodeAscii85('<~z~>'), new Uint8Array([0, 0, 0, 0]));
  assert.throws(() => decodeAscii85('<~invalid\x7f~>'), /Invalid Ascii85 character/);
});
