const test = require('node:test');
const assert = require('node:assert/strict');
const { buildQuadtree } = require('../assets/js/barnes-hut-nbody.js');

test('Barnes-Hut quadtree force matches direct O(N^2) sum at theta=0', () => {
  const bodies = [
    { x: -40, y: 10, vx: 0, vy: 0, mass: 10 },
    { x: 50, y: -20, vx: 0, vy: 0, mass: 25 },
    { x: 15, y: 60, vx: 0, vy: 0, mass: 15 }
  ];
  const tree = buildQuadtree(bodies, 400);
  const fTree = tree.computeForce(bodies[0], 0, 1.0, 5);

  let fxDirect = 0;
  let fyDirect = 0;
  for (let i = 1; i < bodies.length; i++) {
    const dx = bodies[i].x - bodies[0].x;
    const dy = bodies[i].y - bodies[0].y;
    const distSq = dx * dx + dy * dy + 25;
    const dist = Math.sqrt(distSq);
    const f = (bodies[0].mass * bodies[i].mass) / (distSq * dist);
    fxDirect += f * dx;
    fyDirect += f * dy;
  }

  assert.ok(Math.abs(fTree.fx - fxDirect) < 1e-6);
  assert.ok(Math.abs(fTree.fy - fyDirect) < 1e-6);
});
