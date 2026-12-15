const test = require('node:test');
const assert = require('node:assert/strict');
const { computeRepulsion, DotLattice } = require('../assets/js/vfx-magnetic-grid-wave.js');

test('Magnetic grid clamps radial falloff, converges springs, and sleeps when idle', () => {
  const far = computeRepulsion(200, 200, 0, 0, 100, 20);
  assert.deepEqual(far, { tx: 200, ty: 200 });

  const lattice = new DotLattice(120, 120, 40);
  lattice.step({ x: 60, y: 60 }, 100, 20);
  let active = true;
  for (let i = 0; i < 120 && active; i++) {
    active = lattice.step(null, 100, 20);
  }
  assert.equal(active, false, 'Lattice should sleep at zero CPU when stationary');
});
