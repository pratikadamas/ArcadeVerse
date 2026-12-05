const test = require('node:test');
const assert = require('node:assert/strict');
const Sand = require('../assets/js/granular-sand-pbd.js');

test('PBD granular solver enforces non-penetration distance constraints', () => {
  const sim = Sand.createParticles(18, 6, 200, 200);
  for (let k = 0; k < 30; k++) {
    Sand.stepPBD(sim, 4);
  }
  const ps = sim.particles;
  for (let i = 0; i < ps.length; i++) {
    for (let j = i + 1; j < ps.length; j++) {
      const d = Math.hypot(ps[j].x - ps[i].x, ps[j].y - ps[i].y);
      assert.ok(d >= ps[i].r + ps[j].r - 0.5, `Particles ${i} and ${j} penetrated: d=${d}`);
    }
  }
});
