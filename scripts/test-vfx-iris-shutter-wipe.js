const test = require('node:test');
const assert = require('node:assert/strict');
const { buildIrisPolygon, computeDiamondStagger } = require('../assets/js/vfx-iris-shutter-wipe.js');

test('Iris polygon generates n >= 5 vertices and diamond stagger schedules monotonically', () => {
  const poly = buildIrisPolygon(100, 100, 50, 8, 0);
  assert.equal(poly.length, 8);
  const polyMin = buildIrisPolygon(100, 100, 50, 3, 0);
  assert.equal(polyMin.length, 5);

  const tiles = computeDiamondStagger(4, 4, 0.5);
  assert.equal(tiles.length, 16);
  assert.ok(tiles[0].delay < tiles[15].delay);
});
