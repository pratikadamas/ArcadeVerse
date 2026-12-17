const test = require('node:test');
const assert = require('node:assert/strict');
const { processRingMod } = require('../assets/js/diode-ring-modulator-lab.js');

test('Balanced 4-diode ring modulator rejects carrier when modulator is zero and mismatch is zero', () => {
  const carrier = Array.from({ length: 128 }, (_, i) => Math.sin((2 * Math.PI * 8 * i) / 128));
  const zeroMod = new Array(128).fill(0);
  const out = processRingMod(carrier, zeroMod, 0);
  assert.ok(out.every((v) => Math.abs(v) < 1e-12));
});
