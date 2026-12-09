const test = require('node:test');
const assert = require('node:assert/strict');
const { decodeVLQ, parseTrackEvents } = require('../assets/js/midi-smf-inspector.js');

test('MIDI SMF decodes VLQ (0x81 0x00 -> 128) and running status events', () => {
  const vlq = decodeVLQ(new Uint8Array([0x81, 0x00]), 0);
  assert.equal(vlq.value, 128);
  assert.equal(vlq.nextOffset, 2);

  // Note On + running status Note On
  const track = new Uint8Array([0x00, 0x90, 0x3c, 0x64, 0x81, 0x00, 0x40, 0x50]);
  const events = parseTrackEvents(track);
  assert.equal(events.length, 2);
  assert.equal(events[1].delta, 128);
  assert.equal(events[1].status, 0x90);
});
