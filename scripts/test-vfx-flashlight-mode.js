const test = require('node:test');
const assert = require('node:assert/strict');
const { clampRadius, buildSpotlightGradient } = require('../assets/js/vfx-flashlight-mode.js');

test('Flashlight mode clamps radius and formats radial-gradient', () => {
  assert.equal(clampRadius(10), 60);
  assert.equal(clampRadius(999), 480);
  const grad = buildSpotlightGradient(150, 200, 200, 0.9);
  assert.ok(grad.includes('circle 200px at 150px 200px'));
  assert.ok(grad.includes('rgba(2,6,23,0.9)'));
});
