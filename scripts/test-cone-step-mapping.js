const test = require('node:test');
const assert = require('node:assert/strict');
const { buildConeMap, traceConeRay } = require('../assets/js/cone-step-mapping.js');

test('Cone-step mapping detects cliff intersection without tunneling', () => {
  const heights = Array.from({ length: 64 }, (_, i) => (i > 30 && i < 42 ? 0.75 : 0.15));
  const cones = buildConeMap(heights);
  const res = traceConeRay(heights, cones, 0.1, 0.6, 0.85, -0.2);
  assert.equal(res.hit, true);
  assert.ok(res.steps < 64);
});
