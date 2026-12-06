const test = require('node:test');
const assert = require('node:assert/strict');
const TCB = require('../assets/js/tcb-spline-lab.js');

test('TCB with T=0, C=0, B=0 equals Catmull-Rom and interpolates endpoints', () => {
  const p0 = { x: 0, y: 0 };
  const p1 = { x: 1, y: 2 };
  const p2 = { x: 3, y: 1 };
  const p3 = { x: 4, y: 3 };

  const start = TCB.evalTCBSegment(p0, p1, p2, p3, 0, 0, 0, 0);
  const end = TCB.evalTCBSegment(p0, p1, p2, p3, 1, 0, 0, 0);
  assert.ok(Math.hypot(start.x - p1.x, start.y - p1.y) < 1e-12);
  assert.ok(Math.hypot(end.x - p2.x, end.y - p2.y) < 1e-12);

  const midTCB = TCB.evalTCBSegment(p0, p1, p2, p3, 0.5, 0, 0, 0);
  const midCR = TCB.evalCatmullRom(p0, p1, p2, p3, 0.5);
  assert.ok(Math.hypot(midTCB.x - midCR.x, midTCB.y - midCR.y) < 1e-12);
});
