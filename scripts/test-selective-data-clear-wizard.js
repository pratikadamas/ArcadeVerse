const test = require('node:test');
const assert = require('node:assert/strict');
const {
  classifyStorageKey,
  summarizeStorageBuckets,
  clearBucket
} = require('../assets/js/selective-data-clear-wizard.js');

test('classifyStorageKey groups ArcadeVerse keys and ignores external keys', () => {
  assert.equal(classifyStorageKey('arcadeverse_search_history'), 'Search & Filters');
  assert.equal(classifyStorageKey('arcadeverse_highscore_pong'), 'High Scores');
  assert.equal(classifyStorageKey('a11y-char-key-guard'), 'UI & A11y Preferences');
  assert.equal(classifyStorageKey('other_site_token'), 'external');
});

test('clearBucket removes only the selected bucket and preserves others', () => {
  const map = new Map([
    ['arcadeverse_search_q', 'chess'],
    ['arcadeverse_highscore_1', '900'],
    ['other_key', 'keep']
  ]);
  const mockStorage = {
    get length() { return map.size; },
    key: (i) => Array.from(map.keys())[i],
    getItem: (k) => map.get(k),
    removeItem: (k) => map.delete(k)
  };
  const removed = clearBucket(mockStorage, 'Search & Filters');
  assert.equal(removed, 1);
  assert.equal(map.has('arcadeverse_highscore_1'), true);
  assert.equal(map.has('other_key'), true);
  assert.equal(summarizeStorageBuckets(mockStorage)['Search & Filters'].keys.length, 0);
});
