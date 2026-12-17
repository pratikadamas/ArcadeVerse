const test = require('node:test');
const assert = require('node:assert/strict');
const { lzwEncode, lzwDecode } = require('../assets/js/lzw-prefix-trie-lab.js');

test('LZW lossless roundtrip handles KWKWK corner case', () => {
  const samples = ['ABABABA', 'TOBEORNOTTOBEORTOBEORNOT', 'KWKWK_KWKWK_KWKWK'];
  samples.forEach((s) => {
    const encoded = lzwEncode(s);
    const decoded = lzwDecode(encoded);
    assert.equal(decoded, s);
  });
});
