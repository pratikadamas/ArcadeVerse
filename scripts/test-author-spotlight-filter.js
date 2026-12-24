'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
  normalizeGithubHandle,
  aggregateAuthors,
  filterGamesByAuthors
} = require('../assets/js/author-spotlight-filter.js');

const SAMPLE_GAMES = [
  { id: 'g1', github: 'https://github.com/AliceDev/' },
  { id: 'g2', github: '@alicedev' },
  { id: 'g3', github: 'alicedev' },
  { id: 'g4', github: 'BobCoder' },
  { id: 'g5', author: 'Carol' }
];

test('normalizeGithubHandle deduplicates URL, @handle, and case variants', () => {
  assert.equal(normalizeGithubHandle('https://github.com/AliceDev/'), 'alicedev');
  assert.equal(normalizeGithubHandle('@AliceDev'), 'alicedev');
  assert.equal(normalizeGithubHandle('  alicedev  '), 'alicedev');
  assert.equal(normalizeGithubHandle(''), '');
});

test('aggregateAuthors tallies deduplicated counts and sorts descending', () => {
  const authors = aggregateAuthors(SAMPLE_GAMES);
  assert.equal(authors.length, 3);
  assert.equal(authors[0].handle, 'alicedev');
  assert.equal(authors[0].count, 3);
  assert.equal(authors[1].handle, 'bobcoder');
  assert.equal(authors[1].count, 1);
});

test('filterGamesByAuthors filters by multiple selected handles', () => {
  const filtered = filterGamesByAuthors(SAMPLE_GAMES, ['BobCoder', '@carol']);
  assert.deepEqual(filtered.map((g) => g.id), ['g4', 'g5']);
  assert.equal(filterGamesByAuthors(SAMPLE_GAMES, []).length, 5);
});

test('Invalid inputs throw descriptive errors', () => {
  assert.throws(() => aggregateAuthors('not-array'));
  assert.throws(() => filterGamesByAuthors(null, []));
});

test('Source files contain zero Unicode emojis', () => {
  const files = [
    path.join(__dirname, '../assets/js/author-spotlight-filter.js'),
    path.join(__dirname, '../assets/css/author-spotlight-filter.css'),
    path.join(__dirname, 'test-author-spotlight-filter.js')
  ];
  const emojiRegex = /\p{Extended_Pictographic}/u;
  for (const f of files) {
    const content = fs.readFileSync(f, 'utf8');
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${f}`);
  }
});
