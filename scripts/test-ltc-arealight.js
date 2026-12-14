const test = require('node:test');
const assert = require('node:assert/strict');
const ltc = require('../assets/js/ltc-arealight.js');

test('LTC polygon irradiance is non-negative and bounded', () => {
  const quad = [
    [-0.5, -0.5, 0.707],
    [0.5, -0.5, 0.707],
    [0.5, 0.5, 0.707],
    [-0.5, 0.5, 0.707]
  ];
  const irr = ltc.evaluatePolygonIrradiance(quad);
  assert.ok(irr > 0 && irr <= 1.0);
});
