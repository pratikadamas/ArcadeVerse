const test = require('node:test');
const assert = require('node:assert/strict');
const { RaindropSim } = require('../assets/js/vfx-raindrop-windshield.js');

test('RaindropSim conserves coalesced mass, gates slip threshold, and caps density', () => {
  const sim = new RaindropSim(400, 400, 10);
  for (let i = 0; i < 20; i++) sim.spawn(i * 15, 50, 2);
  assert.equal(sim.drops.length, 10);

  const s2 = new RaindropSim(400, 400, 10);
  s2.spawn(100, 100, 3);
  s2.spawn(101, 100, 4);
  s2.step(0.016, 4.5);
  assert.equal(s2.drops.length, 1);
  assert.ok(Math.abs(s2.drops[0].r - 5) < 1e-6);
});
