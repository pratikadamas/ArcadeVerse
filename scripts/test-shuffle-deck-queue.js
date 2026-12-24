const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const sdq = require('../assets/js/shuffle-deck-queue.js');

test('exact permutation coverage without repeats across full deck draws', () => {
  const items = ['g1', 'g2', 'g3', 'g4', 'g5', 'g6'];
  const deck = sdq.createShuffleDeck(items, { seed: 123 });
  const drawn = [];
  for (let i = 0; i < items.length; i++) {
    const res = deck.next();
    assert.equal(res.round, 1);
    drawn.push(res.item);
  }
  assert.equal(new Set(drawn).size, items.length);
  assert.deepEqual(drawn.slice().sort(), items.slice().sort());
});

test('deterministic seeded ordering and clean reshuffle on exhaustion', () => {
  const items = ['a', 'b', 'c', 'd'];
  const d1 = sdq.createShuffleDeck(items, { seed: 99 });
  const d2 = sdq.createShuffleDeck(items, { seed: 99 });
  assert.deepEqual(d1.getDeck(), d2.getDeck());

  for (let i = 0; i < items.length; i++) d1.next();
  assert.equal(d1.remaining(), 0);

  const nextRound = d1.next();
  assert.equal(nextRound.round, 2);
  assert.equal(d1.remaining(), items.length - 1);

  assert.equal(sdq.createShuffleDeck([]).next(), null);
});

test('zero Unicode emojis in JS and CSS files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../assets/js/shuffle-deck-queue.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../assets/css/shuffle-deck-queue.css'), 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
});
