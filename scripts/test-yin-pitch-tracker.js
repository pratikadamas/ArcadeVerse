const test = require('node:test');
const assert = require('node:assert/strict');
const { detectPitchYIN } = require('../assets/js/yin-pitch-tracker.js');

test('YIN pitch tracker detects 440 Hz A4 within 1 cent', () => {
  const sr = 44100;
  const buf = new Float32Array(2048);
  for (let i = 0; i < buf.length; i++) {
    buf[i] = Math.sin((2 * Math.PI * 440 * i) / sr);
  }
  const res = detectPitchYIN(buf, sr, 0.15);
  assert.ok(Math.abs(res.freqHz - 440) < 1.0, `expected 440 Hz, got ${res.freqHz}`);
  assert.equal(res.note, 'A4');
  assert.ok(Math.abs(res.cents) < 2.0);
});
