const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const cta = require('../assets/js/catalog-tag-affinity.js');

test('exact Jaccard |A n B| / |A u B| scoring accuracy', () => {
  const a = new Set(['physics', 'puzzle', '2d']);
  const b = new Set(['physics', '2d', 'arcade']);
  // |A n B| = 2, |A u B| = 4 -> 0.5
  assert.equal(cta.jaccardSimilarity(a, b), 0.5);
  assert.equal(cta.jaccardSimilarity(new Set(), new Set()), 0);
});

test('self-exclusion invariant and stable alphabetical tie-breaking', () => {
  const target = { id: 'g1', title: 'Alpha', category: 'Puzzle', tags: ['logic', 'grid'] };
  const registry = [
    target,
    { id: 'g2', title: 'Zebra', category: 'Puzzle', tags: ['logic'] },
    { id: 'g3', title: 'Beta', category: 'Puzzle', tags: ['logic'] },
    { id: 'g4', title: 'Gamma', category: 'Puzzle', tags: ['logic', 'grid'] },
    { id: 'g5', title: 'Delta', category: 'Arcade', tags: ['action'] }
  ];

  const related = cta.getRelatedGames(target, registry, { limit: 4 });
  assert.equal(related.length, 4);
  assert.equal(related.some((r) => r.game.id === 'g1'), false, 'target game must be excluded');
  assert.equal(related[0].game.title, 'Gamma');
  // Beta and Zebra tie on score -> alphabetical tie-break puts Beta before Zebra
  assert.equal(related[1].game.title, 'Beta');
  assert.equal(related[2].game.title, 'Zebra');
});

test('zero Unicode emojis in JS and CSS files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../assets/js/catalog-tag-affinity.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../assets/css/catalog-tag-affinity.css'), 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
});
