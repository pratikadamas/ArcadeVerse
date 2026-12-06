const test = require('node:test');
const assert = require('node:assert/strict');
const { slerp, nlerp, fromAxisAngle } = require('../assets/js/quaternion-slerp-lab.js');

test('quaternion SLERP maintains unit norm and constant angular velocity', () => {
  const q0 = fromAxisAngle(0, 0, 1, 0);
  const q1 = fromAxisAngle(0, 0, 1, Math.PI * 0.5);
  const qMid = slerp(q0, q1, 0.5);
  const norm = Math.hypot(qMid.x, qMid.y, qMid.z, qMid.w);
  assert.ok(Math.abs(norm - 1) < 1e-6);

  const expected = fromAxisAngle(0, 0, 1, Math.PI * 0.25);
  assert.ok(Math.abs(qMid.z - expected.z) < 1e-5);
  assert.ok(Math.abs(qMid.w - expected.w) < 1e-5);

  const nMid = nlerp(q0, q1, 0.5);
  assert.ok(Math.abs(Math.hypot(nMid.x, nMid.y, nMid.z, nMid.w) - 1) < 1e-6);
});
