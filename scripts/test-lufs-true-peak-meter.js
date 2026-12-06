const test = require('node:test');
const assert = require('node:assert/strict');
const { measureLUFS, measureTruePeakDbTP } = require('../assets/js/lufs-true-peak-meter.js');

test('LUFS and True-Peak meter measures 1 kHz sine accurately', () => {
  const sr = 48000;
  const n = 4800;
  const sine = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    sine[i] = 0.5 * Math.sin((2 * Math.PI * 1000 * i) / sr);
  }
  const lufs = measureLUFS(sine, sine);
  const tp = measureTruePeakDbTP(sine);
  assert.ok(lufs > -12 && lufs < -6, `expected LUFS near -9, got ${lufs}`);
  assert.ok(tp > -6.5 && tp < -5.5, `expected dBTP near -6, got ${tp}`);
});
