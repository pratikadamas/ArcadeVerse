const test = require('node:test');
const assert = require('node:assert/strict');
const { computeDegaussState } = require('../assets/js/vfx-crt-degauss-coil.js');

test('CRT degauss state decays envelope and bounds hue-rotation angle', () => {
  const s0 = computeDegaussState(0);
  const sMid = computeDegaussState(0.35);
  const sEnd = computeDegaussState(1);

  assert.equal(s0.envelope, 1);
  assert.equal(sEnd.envelope, 0);
  assert.ok(sMid.envelope < s0.envelope);
  assert.ok(sMid.hueDeg >= 0 && sMid.hueDeg < 360);
});
