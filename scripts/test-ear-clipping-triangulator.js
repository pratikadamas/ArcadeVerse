const test = require('node:test');
const assert = require('node:assert/strict');
const { triangulatePolygon, signedArea } = require('../assets/js/ear-clipping-triangulator.js');

test('Ear-clipping triangulator produces V - 2 triangles with positive signed area', () => {
  const poly = [[0, 0], [4, 0], [4, 4], [2, 2], [0, 4]];
  const tris = triangulatePolygon(poly);
  assert.equal(tris.length, poly.length - 2);
  tris.forEach((t) => {
    assert.ok(signedArea(t) > 0);
  });
});
