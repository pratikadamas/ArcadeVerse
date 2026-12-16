const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ffi = require('../assets/js/flac-frame-inspector.js');

test('exact synthetic FLAC STREAMINFO parsing', () => {
  const header = ffi.createSyntheticFlacHeader();
  const info = ffi.parseFlacStreamInfo(header);
  assert.equal(info.ok, true);
  assert.equal(info.minBlockSize, 4096);
  assert.equal(info.maxBlockSize, 4096);
  assert.equal(info.sampleRate, 44100);
  assert.equal(info.channels, 2);
  assert.equal(info.bitsPerSample, 16);
  assert.equal(info.totalSamples, 68);
});

test('Golomb-Rice zigzag sample decoding', () => {
  assert.equal(ffi.zigzagDecode(0), 0);
  assert.equal(ffi.zigzagDecode(1), -1);
  assert.equal(ffi.zigzagDecode(2), 1);
  assert.equal(ffi.zigzagDecode(3), -2);

  // param = 1:
  // u=0 -> q=0, r=0 -> bits: 1 0
  // u=1 -> q=0, r=1 -> bits: 1 1
  // u=2 -> q=1, r=0 -> bits: 0 1 0
  // u=3 -> q=1, r=1 -> bits: 0 1 1
  // Bits: 10 11 010 0 11... -> 10110100 11000000 = 0xb4, 0xc0
  const residuals = ffi.decodeRiceResiduals(new Uint8Array([0xb4, 0xc0]), 4, 1);
  assert.deepEqual(Array.from(residuals), [0, -1, 1, -2]);
});

test('CRC-8 and CRC-16 checksum validation', () => {
  const data = new Uint8Array([0x31, 0x32, 0x33, 0x34, 0x35, 0x36, 0x37, 0x38, 0x39]);
  assert.equal(ffi.crc8Flac(data), 0xf4);
  assert.equal(ffi.crc16Flac(data), 0xfee8);
});

test('zero Unicode emojis in JS and CSS files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../assets/js/flac-frame-inspector.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../assets/css/flac-frame-inspector.css'), 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
});
