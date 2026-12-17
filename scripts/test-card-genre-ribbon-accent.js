const test = require('node:test');
const assert = require('node:assert/strict');
const { getGenreToken } = require('../assets/js/card-genre-ribbon-accent.js');

test('Genre ribbon maps known categories and provides safe fallback for unknown genres', () => {
  assert.equal(getGenreToken('Puzzle').color, '#38bdf8');
  assert.equal(getGenreToken('ACTION').label, 'Action');
  assert.equal(getGenreToken('unknown-genre').color, '#94a3b8');
  assert.equal(getGenreToken('').label, 'General');
});
