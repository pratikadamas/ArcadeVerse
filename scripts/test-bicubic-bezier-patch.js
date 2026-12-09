const test = require('node:test');
const assert = require('node:assert/strict');
const { createDefaultPatch, evaluatePatch, evaluateNormal } = require('../assets/js/bicubic-bezier-patch.js');

test('bicubic bezier patch interpolates corners and produces unit normals', () => {
  const grid = createDefaultPatch();
  const s00 = evaluatePatch(grid, 0, 0);
  const s11 = evaluatePatch(grid, 1, 1);
  assert.deepEqual(s00, grid[0][0]);
  assert.deepEqual(s11, grid[3][3]);

  const n = evaluateNormal(grid, 0.5, 0.5);
  const len = Math.hypot(n.x, n.y, n.z);
  assert.ok(Math.abs(len - 1.0) < 1e-6);
});
