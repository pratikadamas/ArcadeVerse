const test = require('node:test');
const assert = require('node:assert/strict');
const DC = require('../assets/js/dual-contouring-lab.js');

test('QEF vertex clamping within cell bounds and sharp 90-degree corner recovery', () => {
  // Corner at (1.0, 1.0) inside cell [0.5, 1.5] x [0.5, 1.5]
  const hermite = [
    { px: 1.0, py: 0.7, nx: 1, ny: 0 },
    { px: 0.7, py: 1.0, nx: 0, ny: 1 }
  ];
  const v = DC.solveQEF2D(hermite, 0.5, 0.5, 1.5, 1.5);
  assert.ok(v.x >= 0.5 && v.x <= 1.5 && v.y >= 0.5 && v.y <= 1.5, 'Vertex must be clamped inside cell');
  assert.ok(Math.hypot(v.x - 1.0, v.y - 1.0) < 1e-2, `Expected sharp corner (1,1), got (${v.x}, ${v.y})`);
});
