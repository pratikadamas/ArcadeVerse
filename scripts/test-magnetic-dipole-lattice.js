const test = require('node:test');
const assert = require('node:assert/strict');
const Mag = require('../assets/js/magnetic-dipole-lattice.js');

test('Magnetic lattice satisfies |M| <= 1 and aligns under strong external field', () => {
  const lat = Mag.createLattice(16, 123);
  lat.H = 3.0;
  lat.T = 0.8;
  Mag.stepMetropolis(lat, 15);
  const m = Mag.magnetization(lat);
  assert.ok(Math.abs(m) <= 1.0, `Magnetization ${m} out of [-1, 1]`);
  assert.ok(m > 0.8, `Strong positive field should align spins, got M=${m}`);
});
