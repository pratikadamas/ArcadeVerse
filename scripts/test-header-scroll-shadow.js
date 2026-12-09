const test = require('node:test');
const assert = require('node:assert/strict');
const shadow = require('../assets/js/header-scroll-shadow.js');

test('scroll threshold hysteresis prevents flicker near top of page', () => {
  assert.equal(shadow.nextElevationState(false, 12, 24, 8), false);
  assert.equal(shadow.nextElevationState(false, 25, 24, 8), true);
  assert.equal(shadow.nextElevationState(true, 15, 24, 8), true);
  assert.equal(shadow.nextElevationState(true, 6, 24, 8), false);
});
