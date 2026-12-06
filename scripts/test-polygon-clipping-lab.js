const test = require('node:test');
const assert = require('node:assert/strict');
const { sutherlandHodgmanClip, polygonArea } = require('../assets/js/polygon-clipping-lab.js');

test('Sutherland-Hodgman clips diamond against square', () => {
  const clip = [
    { x: 0, y: 0 },
    { x: 10, y: 0 },
    { x: 10, y: 10 },
    { x: 0, y: 10 },
  ];
  const subject = [
    { x: 5, y: -5 },
    { x: 15, y: 5 },
    { x: 5, y: 15 },
    { x: -5, y: 5 },
  ];
  const out = sutherlandHodgmanClip(subject, clip);
  assert.equal(out.length, 8);
  const area = polygonArea(out);
  assert.ok(Math.abs(area - 100) < 1e-6, `expected area 100, got ${area}`);
});
