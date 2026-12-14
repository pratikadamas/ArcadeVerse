const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const sim = require('../assets/js/similar-games-strip.js');

test('getSimilarGames ranks matching category and shared tags and excludes target', () => {
  const target = { id: 'a', title: 'Optics', category: 'Puzzle', tags: ['optics', 'mirrors'] };
  const catalog = [
    target,
    { id: 'b', title: 'Laser Grid', category: 'Puzzle', tags: ['optics', 'mirrors'] },
    { id: 'c', title: 'Race Car', category: 'Racing', tags: ['cars'] },
    { id: 'd', title: 'Lens Puzzle', category: 'Puzzle', tags: ['optics'] }
  ];
  const res = sim.getSimilarGames(target, catalog, 2);
  assert.deepEqual(res.map((g) => g.id), ['b', 'd']);
});

test('zero Unicode emojis across similar-games-strip files', () => {
  const rx = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (const rel of ['../assets/js/similar-games-strip.js', '../assets/css/similar-games-strip.css']) {
    assert.equal(rx.test(fs.readFileSync(path.join(__dirname, rel), 'utf8')), false);
  }
});
