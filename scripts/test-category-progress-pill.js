const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const cp = require('../assets/js/category-progress-pill.js');

test('computeCategoryProgress counts played titles accurately per genre', () => {
  const catalog = [
    { id: 'g1', category: 'Puzzle' },
    { id: 'g2', category: 'Puzzle' },
    { id: 'g3', category: 'Action' }
  ];
  const res = cp.computeCategoryProgress(catalog, new Set(['g1', 'g3']), 'Puzzle');
  assert.equal(res.played, 1);
  assert.equal(res.total, 2);
  assert.equal(res.percent, 50);
  assert.equal(res.label, 'Played 1 / 2 Games');
});

test('zero Unicode emojis across category-progress-pill files', () => {
  const rx = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (const rel of ['../assets/js/category-progress-pill.js', '../assets/css/category-progress-pill.css']) {
    assert.equal(rx.test(fs.readFileSync(path.join(__dirname, rel), 'utf8')), false);
  }
});
