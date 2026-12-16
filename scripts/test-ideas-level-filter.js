const test = require('node:test');
const assert = require('node:assert/strict');
const { filterIdeas } = require('../assets/js/ideas-level-filter.js');

test('Ideas level filter combines category, level, and case-insensitive search', () => {
  const ideas = [
    { title: 'Fluid Solver', category: 'Physics', level: 'Level 3', description: 'Eulerian smoke' },
    { title: 'Pause Veil', category: 'UI', level: 'Level 1', description: 'Modal overlay' },
    { title: 'SVF Filter', category: 'Audio', level: 'Level 2', description: 'ZDF filter' }
  ];
  assert.equal(filterIdeas(ideas, { level: 'level 1' }).length, 1);
  assert.equal(filterIdeas(ideas, { category: 'physics', query: 'SMOKE' }).length, 1);
  assert.equal(filterIdeas(ideas, { query: 'nonexistent' }).length, 0);
});
