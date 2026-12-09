const test = require('node:test');
const assert = require('node:assert/strict');
const cc = require('../assets/js/catmull-clark-subdiv.js');

test('Catmull-Clark subdivision scales quad count by 4x per iteration', () => {
  const m0 = cc.createCube();
  assert.equal(m0.faces.length, 6);
  const m1 = cc.subdivide(m0);
  assert.equal(m1.faces.length, 24);
  const m2 = cc.subdivide(m1);
  assert.equal(m2.faces.length, 96);
});
