const test = require('node:test');
const assert = require('node:assert/strict');
const ws = require('../assets/js/waveset-distortion-lab.js');

test('zero-crossing detection alternates polarity cleanly', () => {
  const buf = new Float32Array(128);
  for (let i = 0; i < buf.length; i++) buf[i] = Math.sin((2 * Math.PI * i) / 32);
  const crossings = ws.findZeroCrossings(buf);
  assert.ok(crossings.length >= 6);
  for (let i = 1; i < crossings.length; i++) {
    assert.notEqual(crossings[i].polarity, crossings[i - 1].polarity);
  }
});

test('waveset repetition scales energy proportionally and stays bounded', () => {
  const buf = new Float32Array(128);
  for (let i = 0; i < buf.length; i++) buf[i] = 0.8 * Math.sin((2 * Math.PI * i) / 32);
  const sets = ws.segmentWavesets(buf);
  const once = ws.transformWavesets(sets, { repeat: 1 });
  const twice = ws.transformWavesets(sets, { repeat: 2 });
  const e1 = ws.computeEnergy(once);
  const e2 = ws.computeEnergy(twice);
  assert.ok(Math.abs(e2 - 2 * e1) < 1e-4);
  for (let i = 0; i < twice.length; i++) {
    assert.ok(Number.isFinite(twice[i]) && twice[i] >= -1 && twice[i] <= 1);
  }
});
