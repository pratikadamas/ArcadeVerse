const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const exif = require('../assets/js/exif-tiff-ifd-parser.js');

test('little-endian (II) and big-endian (MM) tag decoding parity', () => {
  // Orientation (0x0112) = 6
  const leTiff = new Uint8Array([
    0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00,
    0x01, 0x00,
    0x12, 0x01, 0x03, 0x00, 0x01, 0x00, 0x00, 0x00, 0x06, 0x00, 0x00, 0x00,
    0x00, 0x00, 0x00, 0x00
  ]);

  const beTiff = new Uint8Array([
    0x4d, 0x4d, 0x00, 0x2a, 0x00, 0x00, 0x00, 0x08,
    0x00, 0x01,
    0x01, 0x12, 0x00, 0x03, 0x00, 0x00, 0x00, 0x01, 0x00, 0x06, 0x00, 0x00,
    0x00, 0x00, 0x00, 0x00
  ]);

  const resLE = exif.parseTiffIfd(leTiff);
  const resBE = exif.parseTiffIfd(beTiff);

  assert.equal(resLE.ok, true);
  assert.equal(resBE.ok, true);
  assert.equal(resLE.littleEndian, true);
  assert.equal(resBE.littleEndian, false);
  assert.equal(resLE.entries[0].name, 'Orientation');
  assert.equal(resBE.entries[0].name, 'Orientation');
  assert.equal(resLE.entries[0].value, 6);
  assert.equal(resBE.entries[0].value, 6);
});

test('pointer cycle protection on malformed IFD next-offset', () => {
  // Next IFD offset points back to 8 (self-loop)
  const loopTiff = new Uint8Array([
    0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00,
    0x01, 0x00,
    0x12, 0x01, 0x03, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00,
    0x08, 0x00, 0x00, 0x00
  ]);
  const res = exif.parseTiffIfd(loopTiff);
  assert.equal(res.ok, true);
  assert.equal(res.cycleDetected, true);
  assert.equal(res.entries.length, 1);
});

test('clean stripped-JPEG byte output removes APP1 and preserves SOI/SOS/EOI', () => {
  // SOI + APP1 (len 8: Exif\0\0) + SOS + data + EOI
  const jpeg = new Uint8Array([
    0xff, 0xd8,
    0xff, 0xe1, 0x00, 0x08, 0x45, 0x78, 0x69, 0x66, 0x00, 0x00,
    0xff, 0xda, 0x00, 0x02, 0x11, 0x22,
    0xff, 0xd9
  ]);
  const stripped = exif.stripJpegExif(jpeg);
  assert.equal(stripped[0], 0xff);
  assert.equal(stripped[1], 0xd8);
  assert.equal(stripped[2], 0xff);
  assert.equal(stripped[3], 0xda);
  assert.equal(stripped[stripped.length - 2], 0xff);
  assert.equal(stripped[stripped.length - 1], 0xd9);
  assert.equal(stripped.length, 10);
});

test('zero Unicode emojis in JS and CSS files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../assets/js/exif-tiff-ifd-parser.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../assets/css/exif-tiff-ifd-parser.css'), 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
});
