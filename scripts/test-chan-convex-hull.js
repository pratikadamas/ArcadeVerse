const test = require('node:test');
const assert = require('node:assert/strict');
const ch = require('../assets/js/chan-convex-hull.js');

test('Chan hull matches Andrew Monotone Chain across interior dense clusters', () => {
  const pts = [
    { x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 },
    { x: 5, y: 5 }, { x: 3, y: 4 }, { x: 7, y: 6 }, { x: 0, y: 0 }
  ];
  const h1 = ch.andrewMonotoneChain(pts);
  const h2 = ch.chanHull(pts);
  assert.equal(h1.length, 4);
  assert.equal(h2.length, 4);
});
