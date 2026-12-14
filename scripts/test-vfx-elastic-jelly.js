const test = require('node:test');
const assert = require('node:assert/strict');
const { JellySpring } = require('../assets/js/vfx-elastic-jelly.js');

test('JellySpring preserves area (sx * sy = 1), damps overshoot, and snaps to rest', () => {
  const spring = new JellySpring({ stiffness: 240, damping: 16, restThreshold: 0.002 });
  spring.impulse(-2.0);
  let active = true;
  for (let i = 0; i < 300 && active; i++) {
    active = spring.step(0.016);
    const { sx, sy } = spring.getScale();
    assert.ok(Math.abs(sx * sy - 1.0) < 1e-9, `Area invariant violated: ${sx * sy}`);
  }
  assert.equal(active, false);
  assert.equal(spring.x, 1.0);
  assert.equal(spring.v, 0.0);
});
