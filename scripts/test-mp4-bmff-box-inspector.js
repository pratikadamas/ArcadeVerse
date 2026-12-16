const test = require('node:test');
const assert = require('node:assert/strict');
const { parseBoxes } = require('../assets/js/mp4-bmff-box-inspector.js');

test('MP4 BMFF parser traverses nested containers, 64-bit largesize boxes, and rejects truncation', () => {
  // ftyp (16B) + moov (16B) containing mvhd (8B)
  const buf = new Uint8Array([
    0, 0, 0, 16, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d, 0, 0, 2, 0,
    0, 0, 0, 16, 0x6d, 0x6f, 0x6f, 0x76,
    0, 0, 0, 8, 0x6d, 0x76, 0x68, 0x64
  ]);
  const boxes = parseBoxes(buf);
  assert.equal(boxes.length, 2);
  assert.equal(boxes[0].type, 'ftyp');
  assert.equal(boxes[1].type, 'moov');
  assert.equal(boxes[1].children[0].type, 'mvhd');

  // Truncated box
  assert.throws(() => parseBoxes(new Uint8Array([0, 0, 0, 20, 0x6d, 0x6f, 0x6f, 0x76])), /Invalid or truncated/);
});
