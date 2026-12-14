const test = require('node:test');
const assert = require('node:assert/strict');
const { computeCurlGeometry } = require('../assets/js/vfx-silk-page-curl.js');

test('computeCurlGeometry computes normalized fold normal and bounded progress', () => {
  const g = computeCurlGeometry(800, 600, 600, 450);
  const normLen = Math.hypot(g.normal.x, g.normal.y);
  assert.ok(Math.abs(normLen - 1) < 1e-6);
  assert.ok(g.progress > 0 && g.progress < 1);
  assert.ok(g.foldRadius > 0 && g.foldRadius <= 60);
});
