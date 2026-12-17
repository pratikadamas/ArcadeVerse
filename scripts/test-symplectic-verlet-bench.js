const test = require('node:test');
const assert = require('node:assert/strict');
const { simulateOrbit } = require('../assets/js/symplectic-verlet-bench.js');

test('Symplectic Verlet maintains bounded energy over 5000+ steps while Forward Euler blows up', () => {
  const init = { x: 1.0, y: 0.0, vx: 0.0, vy: 0.85 };
  const verlet = simulateOrbit(init, 5000, 0.02, 'verlet', 'kepler');
  const euler = simulateOrbit(init, 5000, 0.02, 'euler', 'kepler');

  assert.ok(verlet.maxEnergyDrift < 0.01, `Verlet drift too high: ${verlet.maxEnergyDrift}`);
  assert.ok(euler.maxEnergyDrift > 0.2, `Expected Euler energy blowup, got ${euler.maxEnergyDrift}`);
  assert.ok(verlet.maxEnergyDrift < euler.maxEnergyDrift * 0.1);
});
