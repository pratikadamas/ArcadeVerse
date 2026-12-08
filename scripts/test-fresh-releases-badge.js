const test = require('node:test');
const assert = require('node:assert/strict');
const { findLatestCatalogMs, isFreshRelease, sortByNewest } = require('../assets/js/fresh-releases-badge.js');

test('isFreshRelease respects 7-day cutoff and invalid dates safely', () => {
  const reg = [
    { id: 'new1', addedAt: '2026-12-07' },
    { id: 'edge', addedAt: '2026-11-30' },
    { id: 'old1', addedAt: '2026-11-29' },
    { id: 'bad', addedAt: 'not-a-date' },
  ];
  const latest = findLatestCatalogMs(reg);
  assert.equal(isFreshRelease(reg[0], latest, 7), true);
  assert.equal(isFreshRelease(reg[1], latest, 7), true);
  assert.equal(isFreshRelease(reg[2], latest, 7), false);
  assert.equal(isFreshRelease(reg[3], latest, 7), false);

  const sorted = sortByNewest(reg);
  assert.equal(sorted[0].id, 'new1');
});
