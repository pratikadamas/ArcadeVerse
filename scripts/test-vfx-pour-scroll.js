const test = require('node:test');
const assert = require('node:assert/strict');
const { computeMeniscusWave } = require('../assets/js/vfx-pour-scroll.js');

test('computeMeniscusWave returns bounded meniscus points and zero amplitude at endpoints', () => {
  const start = computeMeniscusWave(0, 16, 12);
  assert.equal(start.length, 17);
  assert.ok(start.every((pt) => Math.abs(pt.yOffset) < 1e-6));

  const mid = computeMeniscusWave(0.5, 16, 12);
  assert.ok(mid.some((pt) => Math.abs(pt.yOffset) > 1));
});
