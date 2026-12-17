const test = require('node:test');
const assert = require('node:assert/strict');
const { aggregateAuthorGames } = require('../assets/js/contributor-profile-drawer.js');

test('Contributor drawer aggregates games case-insensitively and handles unknown handles', () => {
  const reg = [
    { title: 'Game A', author: 'Babin123456', category: 'Puzzle', rating: 4.5 },
    { title: 'Game B', author: '@babin123456', category: 'Action', rating: 4.9 },
    { title: 'Game C', author: 'OtherDev', category: 'Arcade', rating: 4.0 }
  ];
  const res = aggregateAuthorGames(reg, '@BABIN123456');
  assert.equal(res.total, 2);
  assert.equal(res.avgRating, 4.7);
  assert.equal(res.categories.Puzzle, 1);

  const empty = aggregateAuthorGames(reg, 'nobody');
  assert.equal(empty.total, 0);
  assert.deepEqual(empty.games, []);
});
