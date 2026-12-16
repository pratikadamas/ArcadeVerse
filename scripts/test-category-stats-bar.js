const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const csb = require('../assets/js/category-stats-bar.js');

test('category share percentages sum to 100%', () => {
  const games = [
    { category: 'arcade' },
    { category: 'arcade' },
    { category: 'puzzle' },
    { category: 'physics' },
    { category: 'strategy' },
    { category: 'rhythm' },
    { category: 'puzzle' }
  ];
  const stats = csb.computeCategoryStats(games);
  assert.equal(stats.total, 7);
  const sum = stats.categories.reduce((acc, c) => acc + c.percent, 0);
  assert.equal(sum, 100);
});

test('zero-empty safety on empty or null input', () => {
  assert.deepEqual(csb.computeCategoryStats([]), { total: 0, categories: [] });
  assert.deepEqual(csb.computeCategoryStats(null), { total: 0, categories: [] });
  assert.deepEqual(csb.computeCategoryStats(undefined), { total: 0, categories: [] });
});

test('zero Unicode emojis in JS and CSS files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../assets/js/category-stats-bar.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../assets/css/category-stats-bar.css'), 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
});
