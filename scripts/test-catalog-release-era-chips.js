const test = require('node:test');
const assert = require('node:assert/strict');
const { classifyReleaseEra, groupGamesByEra, filterGamesByEra } = require('../assets/js/catalog-release-era-chips.js');

test('classifyReleaseEra buckets valid dates and falls back to Retro Classics', () => {
  assert.equal(classifyReleaseEra({ releaseDate: '2026-04-01' }), '2026');
  assert.equal(classifyReleaseEra({ releaseDate: '2025-11-15' }), '2025');
  assert.equal(classifyReleaseEra({ releaseDate: 'not-a-date' }), 'Retro Classics');
  assert.equal(classifyReleaseEra({}), 'Retro Classics');
});

test('filterGamesByEra returns immutable filtered array and accurate counts', () => {
  const games = [
    { id: 'a', releaseDate: '2026-01-10' },
    { id: 'b', releaseDate: '2025-06-01' },
    { id: 'c' }
  ];
  const counts = groupGamesByEra(games);
  assert.equal(counts.All, 3);
  assert.equal(counts['2026'], 1);
  assert.equal(counts['2025'], 1);
  assert.equal(counts['Retro Classics'], 1);

  const filtered = filterGamesByEra(games, '2026');
  assert.equal(filtered.length, 1);
  assert.notEqual(filtered, games);
});
