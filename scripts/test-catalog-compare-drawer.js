'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
  computeSpecDiff,
  createCompareTray
} = require('../assets/js/catalog-compare-drawer.js');

const GAME_A = {
  id: 'asteroids-neo',
  title: 'Asteroids Neo',
  category: 'Arcade',
  author: 'alice',
  tags: ['space', 'shooter', 'retro'],
  playCount: 42
};

const GAME_B = {
  id: 'orbit-puzzle',
  title: 'Orbit Puzzle',
  category: 'Puzzle',
  author: 'alice',
  tags: ['SPACE', 'physics'],
  playCount: 12
};

const GAME_C = {
  id: 'neon-racer',
  title: 'Neon Racer',
  category: 'Racing',
  author: 'bob',
  tags: ['speed'],
  playCount: 5
};

test('Bounded 2-slot tray deduplicates, replaces oldest on overflow, removes, and clears', () => {
  const tray = createCompareTray();
  tray.addGame(GAME_A);
  tray.addGame(GAME_A);
  assert.equal(tray.getSlots().length, 1);

  tray.addGame(GAME_B);
  assert.equal(tray.getSlots().length, 2);

  tray.addGame(GAME_C);
  assert.deepEqual(tray.getSlots().map((g) => g.id), ['orbit-puzzle', 'neon-racer']);

  const rem = tray.removeGame('orbit-puzzle');
  assert.equal(rem.removed, true);
  assert.equal(tray.getSlots().length, 1);

  tray.clear();
  assert.equal(tray.getSlots().length, 0);
});

test('computeSpecDiff computes shared tags, author/category match, and playCountDelta', () => {
  const diff = computeSpecDiff(GAME_A, GAME_B);
  assert.deepEqual(diff.sharedTags, ['space']);
  assert.deepEqual(diff.uniqueTagsA, ['shooter', 'retro']);
  assert.deepEqual(diff.uniqueTagsB, ['physics']);
  assert.equal(diff.sameCategory, false);
  assert.equal(diff.sameAuthor, true);
  assert.equal(diff.playCountDelta, 30);
});

test('Invalid inputs throw descriptive errors', () => {
  const tray = createCompareTray();
  assert.throws(() => tray.addGame(null));
  assert.throws(() => computeSpecDiff(GAME_A, {}));
});

test('Source files contain zero Unicode emojis', () => {
  const files = [
    path.join(__dirname, '../assets/js/catalog-compare-drawer.js'),
    path.join(__dirname, '../assets/css/catalog-compare-drawer.css'),
    path.join(__dirname, 'test-catalog-compare-drawer.js')
  ];
  const emojiRegex = /\p{Extended_Pictographic}/u;
  for (const f of files) {
    const content = fs.readFileSync(f, 'utf8');
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${f}`);
  }
});
