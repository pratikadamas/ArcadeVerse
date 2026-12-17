const test = require('node:test');
const assert = require('node:assert/strict');
const { douglasPeucker, visvalingamWhyatt } = require('../assets/js/polyline-simplifier-lab.js');

test('Douglas-Peucker and Visvalingam-Whyatt preserve endpoints and reduce vertices monotonically', () => {
  const pts = [[0, 0], [1, 0.1], [2, -0.05], [3, 2], [4, 0.1], [5, 0]];
  const dpLow = douglasPeucker(pts, 0.05);
  const dpHigh = douglasPeucker(pts, 0.5);
  assert.deepEqual(dpHigh[0], [0, 0]);
  assert.deepEqual(dpHigh[dpHigh.length - 1], [5, 0]);
  assert.ok(dpHigh.length <= dpLow.length);

  const vw = visvalingamWhyatt(pts, 0.5);
  assert.deepEqual(vw[0], [0, 0]);
  assert.deepEqual(vw[vw.length - 1], [5, 0]);
  assert.ok(vw.length <= pts.length);
});
