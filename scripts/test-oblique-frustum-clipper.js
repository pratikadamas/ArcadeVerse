const test = require('node:test');
const assert = require('node:assert/strict');
const { reflectPointAcrossPlane, applyObliqueNearPlane } = require('../assets/js/oblique-frustum-clipper.js');

test('Plane reflection is an involution R(R(p)) == p', () => {
  const plane = [0, 1, 0, -2];
  const p = [3, 5, -1];
  const r1 = reflectPointAcrossPlane(p, plane);
  const r2 = reflectPointAcrossPlane(r1, plane);
  assert.ok(Math.abs(r2[0] - p[0]) < 1e-12);
  assert.ok(Math.abs(r2[1] - p[1]) < 1e-12);
  assert.ok(Math.abs(r2[2] - p[2]) < 1e-12);
});

test('applyObliqueNearPlane updates third row cleanly', () => {
  const proj = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1.02, -1, 0, 0, -0.2, 0];
  const out = applyObliqueNearPlane(proj, [0, 0, -1, -5]);
  assert.equal(out.length, 16);
  assert.ok(Number.isFinite(out[10]) && Number.isFinite(out[14]));
});
