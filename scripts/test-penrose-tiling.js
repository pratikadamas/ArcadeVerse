const test = require('node:test');
const assert = require('node:assert/strict');
const penrose = require('../assets/js/penrose-tiling.js');

test('Penrose P2/P3 subdivision expands triangle count monotonically', () => {
  const t0 = penrose.createSunWheel();
  assert.equal(t0.length, 10);
  const t1 = penrose.subdivide(t0);
  assert.equal(t1.length, 20);
  const t2 = penrose.subdivide(t1);
  assert.equal(t2.length, 50);
});
