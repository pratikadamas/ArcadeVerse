const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const mc = require('../assets/js/multi-category-or.js');

test('multi-category OR filter returns union of selected genres cleanly', () => {
  const catalog = [
    { id: '1', category: 'Puzzle' },
    { id: '2', category: 'Action' },
    { id: '3', category: 'Strategy' }
  ];
  const st = mc.createMultiCategoryState();
  st.toggle('puzzle');
  st.toggle('strategy');
  const filtered = mc.filterCatalogByCategories(catalog, st.getSelected());
  assert.deepEqual(filtered.map((g) => g.id), ['1', '3']);
  assert.equal(mc.filterCatalogByCategories(catalog, st.clear()).length, 3);
});

test('zero Unicode emojis across multi-category-or files', () => {
  const rx = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (const rel of ['../assets/js/multi-category-or.js', '../assets/css/multi-category-or.css']) {
    assert.equal(rx.test(fs.readFileSync(path.join(__dirname, rel), 'utf8')), false);
  }
});
