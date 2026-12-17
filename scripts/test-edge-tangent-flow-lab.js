const test = require('node:test');
const assert = require('node:assert/strict');
const { computeStructureTensorTangent } = require('../assets/js/edge-tangent-flow-lab.js');

test('Structure tensor tangent is unit-length, bounded coherence [0,1], and safe in flat regions', () => {
  const flat = computeStructureTensorTangent(0, 0);
  assert.equal(flat.coherence, 0);
  assert.ok(Math.abs(Math.hypot(flat.tx, flat.ty) - 1) < 1e-12);

  const edge = computeStructureTensorTangent(3, 4);
  assert.ok(edge.coherence >= 0 && edge.coherence <= 1);
  assert.ok(Math.abs(Math.hypot(edge.tx, edge.ty) - 1) < 1e-12);
});
