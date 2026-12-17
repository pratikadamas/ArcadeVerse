const test = require('node:test');
const assert = require('node:assert/strict');
const { planeQuadric, collapseEdge, simplifyMesh } = require('../assets/js/qem-quadric-mesh.js');

test('Coplanar edge collapse yields near-zero quadric error', () => {
  const q = planeQuadric(0, 0, 1, 0);
  const res = collapseEdge([0, 0, 0], [1, 0, 0], q, q);
  assert.ok(res.error < 1e-10);
});

test('simplifyMesh reduces triangle budget cleanly', () => {
  const verts = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]];
  const faces = [[0, 1, 2], [0, 2, 3]];
  const out = simplifyMesh(verts, faces, 1);
  assert.ok(out.faces.length <= 1);
});
