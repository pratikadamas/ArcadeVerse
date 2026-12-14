const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const faq = require('../assets/js/faq-keyword-filter.js');

test('filterFaqEntries matches across question and answer case-insensitively and toggles details', () => {
  const items = [
    { question: 'How to submit game.json?', answer: 'Include title and github fields.' },
    { question: 'Offline play?', answer: 'Service worker caches core assets.' }
  ];
  assert.equal(faq.filterFaqEntries(items, 'GITHUB').length, 1);
  assert.equal(faq.filterFaqEntries(items, '').length, 2);

  const mockEls = [{ open: false }, { open: false }];
  assert.equal(faq.setAllExpanded(mockEls, true), 2);
  assert.deepEqual(mockEls.map((e) => e.open), [true, true]);
  faq.setAllExpanded(mockEls, false);
  assert.deepEqual(mockEls.map((e) => e.open), [false, false]);
});

test('zero Unicode emojis across faq-keyword-filter files', () => {
  const rx = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (const rel of ['../assets/js/faq-keyword-filter.js', '../assets/css/faq-keyword-filter.css']) {
    assert.equal(rx.test(fs.readFileSync(path.join(__dirname, rel), 'utf8')), false);
  }
});
