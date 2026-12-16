const test = require('node:test');
const assert = require('node:assert/strict');
const { parseGifHeader } = require('../assets/js/gif-lzw-frame-inspector.js');

test('GIF89a parser extracts header, GCT, GCE disposal/delay, and frame descriptors', () => {
  const gif = new Uint8Array([
    0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 2, 0, 2, 0, 0x80, 0, 0,
    0, 0, 0, 255, 255, 255,
    0x21, 0xf9, 0x04, 0x08, 15, 0, 0, 0,
    0x2c, 0, 0, 0, 0, 2, 0, 2, 0, 0,
    2, 2, 0x44, 0x01, 0, 0x3b
  ]);
  const info = parseGifHeader(gif);
  assert.equal(info.signature, 'GIF89a');
  assert.equal(info.width, 2);
  assert.equal(info.gctSize, 2);
  assert.equal(info.frames.length, 1);
  assert.equal(info.frames[0].gce.disposal, 2);
  assert.equal(info.frames[0].gce.delayCs, 15);
});
