const test = require('node:test');
const assert = require('node:assert/strict');
const { aggregateCategories } = require('../assets/js/category-jump-drawer.js');

test('aggregateCategories counts and sorts categories alphabetically', () => {
  const reg = [
    { id: 'a', category: 'Puzzle' },
    { id: 'b', category: 'Arcade' },
    { id: 'c', category: 'Puzzle' },
    { id: 'd', category: 'Simulation' },
  ];
  const res = aggregateCategories(reg);
  assert.deepEqual(res, [
    { category: 'Arcade', count: 1 },
    { category: 'Puzzle', count: 2 },
    { category: 'Simulation', count: 1 },
  ]);
});
