'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
  cycleTagState,
  filterGamesByBooleanTags
} = require('../assets/js/tag-boolean-pills.js');

const GAMES = [
  { id: 'g1', tags: ['arcade', 'space', 'retro'] },
  { id: 'g2', tags: ['arcade', 'puzzle'] },
  { id: 'g3', tags: ['physics', 'space'] }
];

test('cycleTagState transitions neutral -> include -> exclude -> neutral', () => {
  let state = {};
  state = cycleTagState(state, 'Space');
  assert.equal(state.space, 'include');
  state = cycleTagState(state, 'Space');
  assert.equal(state.space, 'exclude');
  state = cycleTagState(state, 'Space');
  assert.equal(state.space, undefined);
});

test('filterGamesByBooleanTags supports AND, OR, and exclude negation', () => {
  const andRes = filterGamesByBooleanTags(GAMES, { include: ['arcade', 'space'], mode: 'AND' });
  assert.deepEqual(andRes.map((g) => g.id), ['g1']);

  const orRes = filterGamesByBooleanTags(GAMES, { include: ['arcade', 'physics'], mode: 'OR' });
  assert.deepEqual(orRes.map((g) => g.id), ['g1', 'g2', 'g3']);

  const exclRes = filterGamesByBooleanTags(GAMES, { include: ['arcade'], exclude: ['retro'], mode: 'OR' });
  assert.deepEqual(exclRes.map((g) => g.id), ['g2']);
});

test('Invalid inputs throw descriptive errors', () => {
  assert.throws(() => cycleTagState({}, ''));
  assert.throws(() => filterGamesByBooleanTags('not-array', {}));
});

test('Source files contain zero Unicode emojis', () => {
  const files = [
    path.join(__dirname, '../assets/js/tag-boolean-pills.js'),
    path.join(__dirname, '../assets/css/tag-boolean-pills.css'),
    path.join(__dirname, 'test-tag-boolean-pills.js')
  ];
  const emojiRegex = /\p{Extended_Pictographic}/u;
  for (const f of files) {
    const content = fs.readFileSync(f, 'utf8');
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${f}`);
  }
});
