const test = require('node:test');
const assert = require('node:assert/strict');
const { generateShards, stepShards } = require('../assets/js/vfx-glass-shatter.js');

test('Glass shatter generates deterministic shards and applies gravity', () => {
  const shards = generateShards(600, 400, 300, 200, { rings: 3, sectors: 8, seed: 42 });
  assert.equal(shards.length, 24);
  const y0 = shards[0].y;
  const vy0 = shards[0].vy;
  stepShards(shards, 0.1, 500);
  assert.ok(shards[0].vy > vy0, 'Gravity should increase downward velocity');
  assert.notEqual(shards[0].y, y0);
  assert.ok(shards[0].alpha < 1);
});
