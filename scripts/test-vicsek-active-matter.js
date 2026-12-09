const test = require('node:test');
const assert = require('node:assert/strict');
const { createVicsekSwarm } = require('../assets/js/vicsek-active-matter.js');

test('Vicsek swarm maintains constant speed and polarization Phi == 1.0 at zero noise', () => {
  const swarm = createVicsekSwarm(30, 10, 0.05, 2.0);
  const phi = swarm.step(0.0, () => 0.5);
  assert.ok(Math.abs(phi - 1.0) < 1e-6);
  for (const p of swarm.particles) {
    assert.equal(p.speed, 0.05);
  }
});
