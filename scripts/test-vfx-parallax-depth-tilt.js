const test = require('node:test');
const assert = require('node:assert/strict');
const { clampTilt, computeTiltAngles } = require('../assets/js/vfx-parallax-depth-tilt.js');

test('Parallax tilt clamps angles to +/-12deg and centers at (0.5, 0.5)', () => {
  assert.equal(clampTilt(45, 12), 12);
  assert.equal(clampTilt(-45, 12), -12);

  const center = computeTiltAngles(0.5, 0.5, 12);
  assert.equal(center.rotateX, 0);
  assert.equal(center.rotateY, 0);

  const corner = computeTiltAngles(1, 0, 12);
  assert.equal(corner.rotateX, 12);
  assert.equal(corner.rotateY, 12);
});
