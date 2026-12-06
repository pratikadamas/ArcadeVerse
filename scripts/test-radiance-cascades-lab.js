const test = require('node:test');
const assert = require('node:assert/strict');
const RC = require('../assets/js/radiance-cascades-lab.js');

test('Cascade intervals scale by 4^level and radiance merging is non-negative', () => {
  const i0 = RC.cascadeInterval(0, 4);
  const i1 = RC.cascadeInterval(1, 4);
  const i2 = RC.cascadeInterval(2, 4);
  assert.equal(i0.t0, 0);
  assert.equal(i0.t1, 4);
  assert.equal(i1.t0, 4);
  assert.equal(i1.t1, 16);
  assert.equal(i2.t0, 16);
  assert.equal(i2.t1, 64);
  assert.ok(RC.mergeRadiance(0.2, 0.5, 0.8) >= 0);
});
