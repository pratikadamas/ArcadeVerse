const test = require('node:test');
const assert = require('node:assert/strict');
const palette = require('../assets/js/quick-recent-palette.js');

test('quick recent palette deduplicates recents, ranks games, and guards input focus', () => {
  assert.equal(palette.isEditableTarget('INPUT'), true);
  assert.equal(palette.isEditableTarget('DIV'), false);
  assert.deepEqual(palette.pushRecent(['b', 'a'], 'a', 5), ['a', 'b']);
  const hits = palette.rankGames([{ title: 'Abacus Master', category: 'puzzle' }, { title: 'Snake', category: 'arcade' }], 'abac');
  assert.equal(hits.length, 1);
  assert.equal(hits[0].title, 'Abacus Master');
});
