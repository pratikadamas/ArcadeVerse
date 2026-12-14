const test = require('node:test');
const assert = require('node:assert/strict');
const { snellRefract, computeSpecularAngle } = require('../assets/js/vfx-liquid-glass.js');

test('Snell refraction and specular rim calculations behave accurately', () => {
  const theta2 = snellRefract(0.5, 1.0, 1.5);
  assert.ok(theta2 !== null && theta2 < 0.5 && theta2 > 0);
  // Total internal reflection when going from dense to sparse beyond critical angle
  assert.equal(snellRefract(1.2, 1.5, 1.0), null);

  const spec = computeSpecularAngle(-0.6, -0.8);
  assert.ok(Math.abs(spec - 1) < 1e-6);
});
