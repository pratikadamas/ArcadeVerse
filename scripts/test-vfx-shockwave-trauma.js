const test = require('node:test');
const assert = require('node:assert/strict');
const { TraumaShake } = require('../assets/js/vfx-shockwave-trauma.js');

test('TraumaShake clamps trauma [0, 1], bounds shake amplitude, and settles to zero', () => {
  const s = new TraumaShake({ decay: 2.0, maxOffset: 12, maxAngleDeg: 3 });
  s.addTrauma(5.0);
  assert.equal(s.trauma, 1.0);

  const mid = s.step(0.016);
  assert.ok(Math.abs(mid.x) <= 12);
  assert.ok(Math.abs(mid.y) <= 12);
  assert.ok(Math.abs(mid.angleDeg) <= 3);

  let settled = null;
  for (let i = 0; i < 60; i++) settled = s.step(0.016);
  assert.equal(settled.active, false);
  assert.equal(settled.x, 0);
  assert.equal(settled.y, 0);
  assert.equal(settled.angleDeg, 0);
});
