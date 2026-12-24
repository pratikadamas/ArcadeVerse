'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
  buildFilterPills,
  dismissPill,
  clearAllFilters,
  computeNextFocusIndex,
  recoverFocusIndex
} = require('../assets/js/active-filter-trail.js');

test('buildFilterPills synthesizes ordered deduplicated pills', () => {
  const pills = buildFilterPills({
    category: 'Arcade',
    search: 'neon',
    difficulty: 'Hard',
    unplayed: true,
    tags: ['retro', 'Retro', 'space']
  });

  assert.equal(pills.length, 6);
  assert.deepEqual(pills.map((p) => p.key), ['category', 'search', 'difficulty', 'unplayed', 'tag', 'tag']);
});

test('dismissPill and clearAllFilters update state cleanly', () => {
  let state = { category: 'Puzzle', search: 'orb', difficulty: '', unplayed: true, tags: ['logic'] };
  state = dismissPill(state, 'search', 'orb');
  assert.equal(state.search, '');
  state = dismissPill(state, 'tag', 'logic');
  assert.deepEqual(state.tags, []);

  const cleared = clearAllFilters();
  assert.equal(buildFilterPills(cleared).length, 0);
});

test('Roving focus navigation and focus recovery after dismissal', () => {
  assert.equal(computeNextFocusIndex(0, 'ArrowRight', 3), 1);
  assert.equal(computeNextFocusIndex(0, 'ArrowLeft', 3), 2);
  assert.equal(computeNextFocusIndex(1, 'Home', 3), 0);
  assert.equal(computeNextFocusIndex(1, 'End', 3), 2);

  assert.equal(recoverFocusIndex(2, 2), 1);
  assert.equal(recoverFocusIndex(0, 0), -1);
});

test('Invalid inputs throw descriptive errors', () => {
  assert.throws(() => buildFilterPills(null));
});

test('Source files contain zero Unicode emojis', () => {
  const files = [
    path.join(__dirname, '../assets/js/active-filter-trail.js'),
    path.join(__dirname, '../assets/css/active-filter-trail.css'),
    path.join(__dirname, 'test-active-filter-trail.js')
  ];
  const emojiRegex = /\p{Extended_Pictographic}/u;
  for (const f of files) {
    const content = fs.readFileSync(f, 'utf8');
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${f}`);
  }
});
