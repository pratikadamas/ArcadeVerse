const test = require('node:test');
const assert = require('node:assert/strict');
const kapitza = require('../assets/js/kapitza-pendulum.js');

test('Kapitza stability criterion and RK4 step remain finite', () => {
  assert.equal(kapitza.isInvertedStable(0.05, 100, 0.5), true);
  assert.equal(kapitza.isInvertedStable(0.01, 5, 0.5), false);
  const next = kapitza.stepRk4({ theta: Math.PI - 0.1, omega: 0, t: 0 }, 0.001, { amp: 0.05, freq: 100, length: 0.5 });
  assert.ok(Number.isFinite(next.theta) && Number.isFinite(next.omega));
});
