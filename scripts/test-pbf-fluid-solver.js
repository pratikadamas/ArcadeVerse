const test = require('node:test');
const assert = require('node:assert/strict');
const { createPbfSystem } = require('../assets/js/pbf-fluid-solver.js');

test('PBF fluid solver steps cleanly with finite bounded coordinates', () => {
  const sys = createPbfSystem(25, 1.2, 1.2);
  for (let i = 0; i < 5; i++) {
    const err = sys.step(0.016, 4);
    assert.ok(Number.isFinite(err));
  }
  for (const p of sys.particles) {
    assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
    assert.ok(p.x >= 0.2 && p.x <= 8.0);
  }
});
