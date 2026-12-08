const test = require('node:test');
const assert = require('node:assert/strict');
const { suggestTopGames } = require('../assets/js/empty-results-suggestions.js');

test('suggestTopGames ranks closest typo matches deterministically', () => {
  const reg = [
    { id: '1', title: 'Tetris', category: 'Puzzle' },
    { id: '2', title: 'Snake', category: 'Arcade' },
    { id: '3', title: 'Chess', category: 'Strategy' },
    { id: '4', title: 'Tetromino', category: 'Puzzle' },
  ];
  const top = suggestTopGames('Tetrs', reg, 3);
  assert.equal(top.length, 3);
  assert.equal(top[0].title, 'Tetris');
});
