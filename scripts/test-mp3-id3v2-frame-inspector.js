const test = require('node:test');
const assert = require('node:assert/strict');
const { unpackSynchsafe, parseId3v2Header, parseMpegFrameHeader } = require('../assets/js/mp3-id3v2-frame-inspector.js');

test('MP3 & ID3v2 parser unpacks synchsafe ints and decodes Layer III headers', () => {
  assert.equal(unpackSynchsafe(0x00, 0x00, 0x02, 0x01), 257);

  const id3 = parseId3v2Header(new Uint8Array([0x49, 0x44, 0x33, 0x03, 0x00, 0x00, 0x00, 0x00, 0x02, 0x01]));
  assert.equal(id3.version, '2.3.0');
  assert.equal(id3.size, 257);

  // 0xFF 0xFA = MPEG-1 Layer III with CRC protection; 0x90 = 128 kbps, 44100 Hz
  const frame = parseMpegFrameHeader(new Uint8Array([0xff, 0xfa, 0x90, 0x00]), 0);
  assert.equal(frame.mpegVersion, 'MPEG-1');
  assert.equal(frame.layer, 'Layer III');
  assert.equal(frame.crcProtected, true);
  assert.equal(frame.bitrateKbps, 128);
  assert.equal(frame.sampleRate, 44100);
});
