/**
 * scripts/test-binary-hex-inspector.js
 * Automated unit test for Client-Side Binary Hex Inspector
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const BinaryHexInspector = require('../assets/js/binary-hex-inspector.js');

test('BinaryHexInspector: Endianness multi-byte struct decoding', () => {
  // 4-byte buffer: 0x01, 0x02, 0x03, 0x04
  const buf = new Uint8Array([0x01, 0x02, 0x03, 0x04]);

  // Big Endian uint32 = 0x01020304 = 16909060
  const be = BinaryHexInspector.decodeStructAtOffset(buf, 0, false);
  assert.equal(be.uint32, 0x01020304);
  assert.equal(be.uint16, 0x0102);

  // Little Endian uint32 = 0x04030201 = 67305985
  const le = BinaryHexInspector.decodeStructAtOffset(buf, 0, true);
  assert.equal(le.uint32, 0x04030201);
  assert.equal(le.uint16, 0x0201);
});

test('BinaryHexInspector: Float32 IEEE-754 precision decoding', () => {
  // Float32 1.0f in big-endian is 0x3F800000
  const buf = new Uint8Array([0x3F, 0x80, 0x00, 0x00]);
  const be = BinaryHexInspector.decodeStructAtOffset(buf, 0, false);
  assert.equal(be.float32, 1.0);
});

test('BinaryHexInspector: Unaligned boundary truncation safety', () => {
  const buf = new Uint8Array([0x10, 0x20]);
  // Offset 1 leaves only 1 byte available
  const res = BinaryHexInspector.decodeStructAtOffset(buf, 1, true);
  assert.equal(res.uint8, 0x20);
  assert.equal(res.uint16, null); // safe truncation
  assert.equal(res.uint32, null);
  assert.equal(res.float64, null);
});

test('BinaryHexInspector: Hex pattern byte search', () => {
  const png = BinaryHexInspector.SAMPLE_BUFFERS['png'];
  // Search for "IHDR" ASCII [0x49, 0x48, 0x44, 0x52]
  const pattern = [0x49, 0x48, 0x44, 0x52];
  const matches = BinaryHexInspector.searchBytes(png, pattern);
  assert.equal(matches.length, 1);
  assert.equal(matches[0], 12); // IHDR chunk begins at offset 12
});

test('BinaryHexInspector: Paginated hex dump row formatting', () => {
  const wav = BinaryHexInspector.SAMPLE_BUFFERS['wav'];
  const dump = BinaryHexInspector.formatHexDump(wav, 0, 2);
  assert.ok(dump.rows.length >= 2);
  assert.equal(dump.rows[0].offset, 0);
  assert.equal(dump.rows[0].offsetStr, '00000000');
  assert.ok(dump.rows[0].ascii.includes('RIFF'));
});
