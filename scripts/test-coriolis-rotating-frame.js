const test = require('node:test');
const assert = require('node:assert/strict');
const { simulateDualFrame } = require('../assets/js/coriolis-rotating-frame.js');

test('Inertial straight-line trajectory matches rotating-frame radius conservation', () => {
  const res = simulateDualFrame({ x0: 0, y0: 0, vx: 1.5, vy: 0.4, omega: 1.8, dt: 0.01, steps: 150 });
  for (let i = 0; i < res.inertial.length; i += 1) {
    const rInertial = Math.hypot(res.inertial[i].x, res.inertial[i].y);
    const rRot = Math.hypot(res.rotating[i].x, res.rotating[i].y);
    assert.ok(Math.abs(rInertial - rRot) < 1e-12);
  }
});
