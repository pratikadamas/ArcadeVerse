const test = require('node:test');
const assert = require('node:assert/strict');
const { createClothMesh, stepXpbd, maxStretchError } = require('../assets/js/xpbd-cloth-hinge.js');

test('XPBD rigid stretch (alpha=0) converges without velocity explosion', () => {
  const mesh = createClothMesh(5, 4, 20);
  for (let i = 0; i < 60; i += 1) {
    stepXpbd(mesh, 1 / 60, 10, 0);
  }
  const err = maxStretchError(mesh);
  assert.ok(Number.isFinite(err) && err < 1.5, `Stretch error too high: ${err}`);
  mesh.particles.forEach((p) => {
    assert.ok(Number.isFinite(p.vx) && Math.abs(p.vx) < 500);
    assert.ok(Number.isFinite(p.vy) && Math.abs(p.vy) < 500);
  });
});
