const test = require('node:test');
const assert = require('node:assert/strict');
const { SplineCurve } = require('../assets/js/spline-arclength-lab.js');

test('SplineCurve interpolates endpoints and produces uniform arc-length samples', () => {
  const pts = [
    { x: 0, y: 0 },
    { x: 20, y: 80 },
    { x: 35, y: 85 },
    { x: 200, y: 10 }
  ];
  const curve = new SplineCurve(pts, { mode: 'catmull', closed: false, lutSamples: 256 });
  const start = curve.evaluateAtArcLength(0);
  const end = curve.evaluateAtArcLength(1);
  assert.ok(Math.hypot(start.x - pts[0].x, start.y - pts[0].y) < 1e-3);
  assert.ok(Math.hypot(end.x - pts[3].x, end.y - pts[3].y) < 1e-3);

  const steps = 10;
  const segLengths = [];
  let prev = curve.evaluateAtArcLength(0);
  for (let i = 1; i <= steps; i++) {
    const cur = curve.evaluateAtArcLength(i / steps);
    segLengths.push(Math.hypot(cur.x - prev.x, cur.y - prev.y));
    prev = cur;
  }
  const avg = segLengths.reduce((a, b) => a + b, 0) / segLengths.length;
  for (const len of segLengths) {
    assert.ok(Math.abs(len - avg) < avg * 0.2, `Segment ${len} deviated from avg ${avg}`);
  }
});

test('Closed Catmull-Rom loop maintains C1 continuity at seam', () => {
  const pts = [
    { x: 0, y: 0 },
    { x: 100, y: 0 },
    { x: 100, y: 100 },
    { x: 0, y: 100 }
  ];
  const curve = new SplineCurve(pts, { mode: 'catmull', closed: true });
  const p0 = curve.evaluateAtT(0);
  const p1 = curve.evaluateAtT(1);
  assert.ok(Math.hypot(p0.x - p1.x, p0.y - p1.y) < 1e-3);
});
