const test = require('node:test');
const assert = require('node:assert/strict');
const { computeMedialAxis } = require('../assets/js/medial-axis-skeleton-lab.js');

test('medial axis extracts interior ridge points inside rectangle', () => {
  const rect = [
    { x: 20, y: 20 },
    { x: 180, y: 20 },
    { x: 180, y: 100 },
    { x: 20, y: 100 },
  ];
  const res = computeMedialAxis(rect, 40, 24, { x0: 0, y0: 0, x1: 200, y1: 120 });
  assert.ok(res.ridges.length > 0);
  for (const r of res.ridges) {
    assert.ok(r.x >= 20 && r.x <= 180);
    assert.ok(r.y >= 20 && r.y <= 100);
    assert.ok(r.radius > 0);
  }
});
