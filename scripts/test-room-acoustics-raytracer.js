const test = require('node:test');
const assert = require('node:assert/strict');
const Acoustics = require('../assets/js/room-acoustics-raytracer.js');

test('Specular reflection law theta_i == theta_r and monotonic energy decay', () => {
  const ref = Acoustics.reflectVector(Math.SQRT1_2, -Math.SQRT1_2, 0, 1);
  assert.ok(Math.abs(ref.dx - Math.SQRT1_2) < 1e-12);
  assert.ok(Math.abs(ref.dy - Math.SQRT1_2) < 1e-12);

  const path = Acoustics.traceRayInBox(100, 100, 0.4, 400, 300, 0.2, 6);
  for (let i = 1; i < path.length; i++) {
    assert.ok(path[i].energy < path[i - 1].energy, 'Energy must decay monotonically per bounce');
  }
});
