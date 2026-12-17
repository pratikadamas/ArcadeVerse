const test = require('node:test');
const assert = require('node:assert/strict');
const { computePercentile, computeTierGap } = require('../assets/js/leaderboard-tier-gap-meter.js');

test('computePercentile handles rank #1, last rank, and single-entry bounds', () => {
  assert.equal(computePercentile(1, 100), 100);
  assert.equal(computePercentile(100, 100), 0);
  assert.equal(computePercentile(1, 1), 100);
});

test('computeTierGap computes remaining points and saturates at top tier', () => {
  const mid = computeTierGap(1000);
  assert.equal(mid.currentTier, 'Silver');
  assert.equal(mid.nextTier, 'Gold');
  assert.equal(mid.pointsRemaining, 500);
  assert.equal(mid.progressPct, 50);

  const top = computeTierGap(9000);
  assert.equal(top.currentTier, 'Diamond');
  assert.equal(top.nextTier, null);
  assert.equal(top.pointsRemaining, 0);
  assert.equal(top.progressPct, 100);
});
