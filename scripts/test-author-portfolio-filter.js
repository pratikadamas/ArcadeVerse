const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const apf = require('../assets/js/author-portfolio-filter.js');

test('case-insensitive author grouping and category histogram counts', () => {
  const registry = [
    { title: 'Game A', author: 'Alice', github: 'AliceDev', category: 'Arcade', featured: false },
    { title: 'Game B', author: 'Alice', github: 'alicedev', category: 'Puzzle', featured: true },
    { title: 'Game C', author: 'Alice', github: 'ALICEDEV', category: 'Arcade', featured: false }
  ];

  const summary = apf.getAuthorSummary(registry, 'AliceDev');
  assert.ok(summary);
  assert.equal(summary.totalGames, 3);
  assert.deepEqual(summary.categories, { Arcade: 2, Puzzle: 1 });
  assert.equal(summary.topTitle, 'Game B');
});

test('safe missing-github fallback', () => {
  const registry = [
    { title: 'Anon Game', author: 'Bob', category: 'Strategy' },
    { title: 'Nameless', category: 'Puzzle' }
  ];
  const idx = apf.buildAuthorIndex(registry);
  assert.equal(idx.bob.totalGames, 1);
  assert.equal(idx.unknown.totalGames, 1);
  assert.equal(apf.getAuthorSummary(registry, 'nonexistent'), null);
});

test('zero Unicode emojis in JS and CSS files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../assets/js/author-portfolio-filter.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../assets/css/author-portfolio-filter.css'), 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
});
