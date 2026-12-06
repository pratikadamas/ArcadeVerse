const test = require('node:test');
const assert = require('node:assert/strict');
const LowPoly = require('../assets/js/lowpoly-mesh-studio.js');

test('Bowyer-Watson satisfies empty-circumcircle Delaunay property', () => {
  const pts = [
    { x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 },
    { x: 5, y: 5 }, { x: 3, y: 7 }, { x: 8, y: 2 }
  ];
  const tris = LowPoly.bowyerWatson(pts);
  assert.ok(tris.length > 0);
  for (const t of tris) {
    for (const p of pts) {
      if (t.includes(p)) continue;
      assert.equal(LowPoly.inCircumcircle(t[0].x, t[0].y, t[1].x, t[1].y, t[2].x, t[2].y, p.x, p.y), false);
    }
  }
});
