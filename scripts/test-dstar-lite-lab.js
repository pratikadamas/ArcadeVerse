const test = require('node:test');
const assert = require('node:assert/strict');
const { createGridPlanner } = require('../assets/js/dstar-lite-lab.js');

test('dynamic obstacle insertion replans optimal shortest path', () => {
  const p = createGridPlanner(6, 6, [0, 0], [0, 5]);
  assert.equal(p.shortestPath().cost, 5);
  p.setWall(0, 2, true);
  assert.equal(p.shortestPath().cost, 7);
});
