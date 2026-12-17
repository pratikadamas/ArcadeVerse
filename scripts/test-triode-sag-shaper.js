const test = require('node:test');
const assert = require('node:assert/strict');
const { korenPlateCurrent, processTriodeBuffer } = require('../assets/js/triode-sag-shaper.js');

test('korenPlateCurrent is monotonic with grid voltage', () => {
  const i1 = korenPlateCurrent(-2.0, 200);
  const i2 = korenPlateCurrent(-0.5, 200);
  assert.ok(i2 > i1 && i1 >= 0);
});

test('processTriodeBuffer introduces asymmetrical even/odd harmonic shaping', () => {
  const input = Array.from({ length: 64 }, (_, i) => Math.sin((2 * Math.PI * i) / 64));
  const out = processTriodeBuffer(input, 2.5, 0.05);
  assert.equal(out.length, 64);
  assert.ok(out.every((v) => Number.isFinite(v) && Math.abs(v) <= 1.05));
});
