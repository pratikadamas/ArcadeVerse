const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const dus = require('../assets/js/discovery-unplayed-spin.js');

test('strict exclusion of played/favorited IDs and seeded determinism', () => {
  const store = {
    [`${dus.PLAY_KEY_PREFIX}g1`]: '2',
    [dus.FAV_KEY]: JSON.stringify(['g2'])
  };
  const mockStorage = {
    getItem: (k) => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null)
  };
  const registry = [
    { id: 'g1', title: 'Played' },
    { id: 'g2', title: 'Favorited' },
    { id: 'g3', title: 'Fresh Gem A' },
    { id: 'g4', title: 'Fresh Gem B' }
  ];

  const p1 = dus.pickUnplayedGame(registry, { storage: mockStorage, seed: 777 });
  const p2 = dus.pickUnplayedGame(registry, { storage: mockStorage, seed: 777 });

  assert.equal(p1.isFallback, false);
  assert.equal(p1.poolSize, 2);
  assert.equal(p1.game.id, p2.game.id);
  assert.ok(p1.game.id === 'g3' || p1.game.id === 'g4');
});

test('full-visited fallback when all titles are played or favorited', () => {
  const store = {
    [`${dus.PLAY_KEY_PREFIX}g1`]: '1',
    [dus.FAV_KEY]: JSON.stringify(['g2'])
  };
  const mockStorage = {
    getItem: (k) => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null)
  };
  const registry = [
    { id: 'g1', title: 'Played' },
    { id: 'g2', title: 'Favorited' }
  ];

  const res = dus.pickUnplayedGame(registry, { storage: mockStorage, seed: 42 });
  assert.equal(res.isFallback, true);
  assert.equal(res.poolSize, 2);
  assert.ok(res.game.id === 'g1' || res.game.id === 'g2');
  assert.equal(dus.pickUnplayedGame([], { storage: mockStorage }), null);
});

test('zero Unicode emojis in JS and CSS files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../assets/js/discovery-unplayed-spin.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../assets/css/discovery-unplayed-spin.css'), 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
});
