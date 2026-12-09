const test = require('node:test');
const assert = require('node:assert/strict');
const { extractIsosurface } = require('../assets/js/marching-tetrahedra-3d.js');

test('Marching Tetrahedra extracts closed triangles on sphere and empty outside', () => {
  const sphere = (x, y, z) => 1.0 / (x * x + y * y + z * z + 0.01);
  const tris = extractIsosurface(sphere, 6, -1.5, 1.5, 1.0);
  assert.ok(tris.length > 0);
  const empty = extractIsosurface(sphere, 4, 5.0, 7.0, 1.0);
  assert.equal(empty.length, 0);
});
