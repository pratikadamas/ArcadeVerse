const test = require('node:test');
const assert = require('node:assert/strict');
const { simulateTrebuchetRelease } = require('../assets/js/trebuchet-lagrangian-sim.js');

test('Trebuchet Lagrangian release converts counterweight potential energy to projectile range', () => {
  const res = simulateTrebuchetRelease({ counterweightMass: 120, projectileMass: 2, dropHeight: 3, efficiency: 0.75 });
  assert.ok(res.kineticEnergy <= res.potentialEnergy);
  assert.ok(res.vRelease > 20);
  assert.ok(res.range > 40);
});
