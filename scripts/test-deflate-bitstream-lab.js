const test = require('node:test');
const assert = require('node:assert/strict');
const zlib = require('node:zlib');
const Deflate = require('../assets/js/deflate-bitstream-lab.js');

test('DEFLATE decoder matches zlib.deflateRawSync on fixed and dynamic Huffman payloads', () => {
  const shortText = 'Hello ArcadeVerse!';
  const compShort = zlib.deflateRawSync(Buffer.from(shortText));
  const resShort = Deflate.inflateRawWithTrace(compShort);
  assert.equal(Buffer.from(resShort.bytes).toString('utf8'), shortText);

  const repeated = 'ABRACADABRA! '.repeat(60);
  const compDyn = zlib.deflateRawSync(Buffer.from(repeated));
  const resDyn = Deflate.inflateRawWithTrace(compDyn);
  assert.equal(Buffer.from(resDyn.bytes).toString('utf8'), repeated);
});
