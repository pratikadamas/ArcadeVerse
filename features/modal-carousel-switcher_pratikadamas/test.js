'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
  resolveCarouselIndex,
  createCarouselState
} = require('./feature.js');

const SAMPLE_GAMES = [
  { id: 'neon-pong', title: 'Neon Pong', category: 'Arcade', author: 'alice' },
  { id: 'orbit-puzzle', title: 'Orbit Puzzle', category: 'Puzzle', author: 'bob' },
  { id: 'drift-king', title: 'Drift King', category: 'Racing', author: 'carol' }
];

test('resolveCarouselIndex handles wrapAround and clamped boundaries', () => {
  assert.equal(resolveCarouselIndex(0, -1, 3, true), 2);
  assert.equal(resolveCarouselIndex(2, 1, 3, true), 0);
  assert.equal(resolveCarouselIndex(0, -1, 3, false), 0);
  assert.equal(resolveCarouselIndex(2, 1, 3, false), 2);
  assert.equal(resolveCarouselIndex(0, 1, 0, true), -1);
});

test('createCarouselState navigates, jumps, updates filtered list, and announces titles', () => {
  const state = createCarouselState(SAMPLE_GAMES, 'orbit-puzzle', { wrapAround: true });
  assert.equal(state.getCurrent().id, 'orbit-puzzle');
  assert.equal(state.getSnapshot().positionLabel, '2 / 3');

  const nextSnap = state.next();
  assert.equal(nextSnap.current.id, 'drift-king');
  assert.ok(nextSnap.announcement.includes('Drift King'));

  const wrapSnap = state.next();
  assert.equal(wrapSnap.current.id, 'neon-pong');

  const prevSnap = state.prev();
  assert.equal(prevSnap.current.id, 'drift-king');

  state.jumpTo('orbit-puzzle');
  assert.equal(state.getCurrent().id, 'orbit-puzzle');

  const emptySnap = state.setGames([]);
  assert.equal(emptySnap.total, 0);
  assert.equal(emptySnap.current, null);
});

test('Repeated state creation/update cycles do not leak or mutate input array', () => {
  const frozen = SAMPLE_GAMES.map((g) => Object.freeze({ ...g }));
  for (let i = 0; i < 50; i++) {
    const s = createCarouselState(frozen, 'neon-pong');
    s.next();
    s.prev();
  }
  assert.equal(frozen.length, 3);
});

test('Invalid inputs throw descriptive errors', () => {
  assert.throws(() => resolveCarouselIndex(0, 1, -1, true));
  assert.throws(() => createCarouselState('not-array'));
});

test('Feature files contain zero Unicode emojis', () => {
  const files = [
    path.join(__dirname, 'feature.json'),
    path.join(__dirname, 'feature.js'),
    path.join(__dirname, 'feature.css'),
    path.join(__dirname, 'test.js')
  ];
  const emojiRegex = /\p{Extended_Pictographic}/u;
  for (const f of files) {
    const content = fs.readFileSync(f, 'utf8');
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${f}`);
  }
});
