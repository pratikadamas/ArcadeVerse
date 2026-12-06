const test = require('node:test');
const assert = require('node:assert/strict');
const NURBS = require('../assets/js/nurbs-curve-workbench.js');

test('NURBS partition of unity sum(R_i(u)) == 1 and exact quarter-circle arc', () => {
  const pts = [{ x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }];
  const w = [1, Math.SQRT1_2, 1];
  const knots = [0, 0, 0, 1, 1, 1];

  for (let k = 0; k <= 10; k++) {
    const u = k / 10;
    const res = NURBS.evalNURBS(pts, w, 2, u, knots);
    const sumR = res.R.reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(sumR - 1.0) < 1e-12, `Partition of unity failed at u=${u}`);
    const radius = Math.hypot(res.x, res.y);
    assert.ok(Math.abs(radius - 1.0) < 1e-12, `Quarter-circle radius ${radius} != 1`);
  }
});
