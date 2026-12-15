const test = require('node:test');
const assert = require('node:assert/strict');
const { generateDendriteSeeds, evaluateBranchTip } = require('../assets/js/vfx-frost-crystal.js');

test('Frost crystal dendrites stay within viewport bounds and reverse cleanly on thaw', () => {
  const w = 800;
  const h = 600;
  const seeds = generateDendriteSeeds(w, h, 24, 99);
  assert.equal(seeds.length, 24);

  for (const b of seeds) {
    assert.ok(b.x >= 0 && b.x <= w);
    assert.ok(b.y >= 0 && b.y <= h);
    const tipHalf = evaluateBranchTip(b, 0.5);
    const tipFull = evaluateBranchTip(b, 1.0);
    assert.ok(tipHalf.length < tipFull.length);
    const tipThawed = evaluateBranchTip(b, 0.0);
    assert.equal(tipThawed.length, 0);
  }
});
