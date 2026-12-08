const test = require('node:test');
const assert = require('node:assert/strict');
const { aggregateByAuthor } = require('../assets/js/author-spotlight-pill.js');

test('aggregateByAuthor groups case-insensitively and counts categories', () => {
  const reg = [
    { id: '1', github: 'Babin123456', category: 'Puzzle' },
    { id: '2', github: 'babin123456', category: 'Arcade' },
    { id: '3', author: 'Babin123456', category: 'Puzzle' },
  ];
  const map = aggregateByAuthor(reg);
  const info = map.get('babin123456');
  assert.equal(info.total, 3);
  assert.deepEqual(info.categories, { Puzzle: 2, Arcade: 1 });
});
