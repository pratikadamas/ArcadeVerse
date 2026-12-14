const test = require('node:test');
const assert = require('node:assert/strict');
const vis = require('../assets/js/visibility-polygon-2d.js');

test('2D visibility polygon computes ray-segment hits and radially sorted vertices', () => {
  const hit = vis.raySegmentIntersection(0, 0, 1, 0, 5, -5, 5, 5);
  assert.ok(hit && Math.abs(hit.t - 5) < 1e-6);

  const poly = vis.computeVisibilityPolygon(100, 100, [[200, 50, 200, 150]], { w: 400, h: 300 });
  assert.ok(poly.length >= 10);
  for (let i = 1; i < poly.length; i++) {
    assert.ok(poly[i - 1].angle <= poly[i].angle);
  }
});
