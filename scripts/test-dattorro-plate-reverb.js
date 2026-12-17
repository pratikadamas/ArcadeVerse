const test = require('node:test');
const assert = require('node:assert/strict');
const { processDattorroImpulse } = require('../assets/js/dattorro-plate-reverb.js');

test('Dattorro plate reverb maintains bounded energy even at decay=1', () => {
  const res = processDattorroImpulse(2048, 1.0);
  assert.equal(res.left.length, 2048);
  assert.ok(res.left.every((v) => Number.isFinite(v) && Math.abs(v) < 10));
  assert.ok(res.right.every((v) => Number.isFinite(v) && Math.abs(v) < 10));
});
