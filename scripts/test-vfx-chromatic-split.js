const test = require('node:test');
const assert = require('node:assert/strict');
const { computeEnvelope, clampDisplacement, generateScanlineSlices } = require('../assets/js/vfx-chromatic-split.js');

test('Chromatic split envelope decays monotonically and clamps displacement', () => {
  assert.equal(computeEnvelope(0), 1);
  assert.equal(computeEnvelope(1), 0);
  assert.ok(computeEnvelope(0.2) > computeEnvelope(0.6));
  assert.equal(clampDisplacement(100, 24), 24);
  assert.equal(clampDisplacement(-100, 24), -24);

  const a = generateScanlineSlices(400, 8, 20, 42);
  const b = generateScanlineSlices(400, 8, 20, 42);
  assert.deepEqual(a, b);
  assert.equal(a.length, 8);
  assert.ok(a.every((s) => Math.abs(s.offset) <= 20));
});
