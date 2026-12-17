const test = require('node:test');
const assert = require('node:assert/strict');
const { analyzeRelaxationOptions } = require('../assets/js/catalog-relax-filter-chips.js');

test('analyzeRelaxationOptions ranks single-constraint relaxations by unlocked count', () => {
  const games = [
    { id: '1', category: 'puzzle', difficulty: 'Easy', tags: ['logic'] },
    { id: '2', category: 'puzzle', difficulty: 'Easy', tags: ['math'] },
    { id: '3', category: 'action', difficulty: 'Hard', tags: ['logic'] }
  ];
  const res = analyzeRelaxationOptions(games, { category: 'puzzle', difficulty: 'Hard' });
  assert.equal(res.length, 2);
  assert.equal(res[0].key, 'difficulty');
  assert.equal(res[0].unlockedCount, 2);
  assert.equal(res[1].key, 'category');
  assert.equal(res[1].unlockedCount, 1);
});

test('analyzeRelaxationOptions returns empty array when no filters are active', () => {
  assert.deepEqual(analyzeRelaxationOptions([{ id: '1' }], {}), []);
});
