const test = require('node:test');
const assert = require('node:assert/strict');
const { rankContributors, filterContributors } = require('../assets/js/leaderboard-podium-filter.js');

test('rankContributors handles ties and case-insensitive filtering', () => {
  const ranked = rankContributors([
    { handle: 'Alice', score: 100 },
    { handle: 'Bob', score: 100 },
    { handle: 'Carol', score: 80 },
  ]);
  assert.equal(ranked[0].rank, 1);
  assert.equal(ranked[1].rank, 1);
  assert.equal(ranked[2].rank, 3);
  assert.equal(ranked[2].tier, 'lpf-bronze');

  const filtered = filterContributors(ranked, 'bob');
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].handle, 'Bob');
});
