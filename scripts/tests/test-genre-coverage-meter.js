const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const gcm = require('../../assets/standalone/js/genre-coverage-meter.js');

test('exact percentage rounding [0..100] and sorted category breakdown', () => {
  const store = {
    [`${gcm.PLAY_KEY_PREFIX}g1`]: '3',
    [`${gcm.PLAY_KEY_PREFIX}g3`]: '1',
    [`${gcm.PLAY_KEY_PREFIX}g4`]: '2'
  };
  const mockStorage = {
    getItem: (k) => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null)
  };

  const games = [
    { id: 'g1', category: 'Arcade' },
    { id: 'g2', category: 'Arcade' },
    { id: 'g3', category: 'Arcade' },
    { id: 'g4', category: 'Puzzle' },
    { id: 'g5', category: 'Strategy' }
  ];

  const res = gcm.computeGenreCoverage(games, mockStorage);
  assert.equal(res.length, 3);
  assert.deepEqual(res[0], { category: 'Puzzle', played: 1, total: 1, percent: 100 });
  assert.deepEqual(res[1], { category: 'Arcade', played: 2, total: 3, percent: 67 });
  assert.deepEqual(res[2], { category: 'Strategy', played: 0, total: 1, percent: 0 });
});

test('unplayed-zero edge case safety', () => {
  assert.deepEqual(gcm.computeGenreCoverage([], null), []);
  assert.deepEqual(gcm.computeGenreCoverage(null, null), []);
  const res = gcm.computeGenreCoverage([{ id: 'x1', category: 'Rhythm' }], null);
  assert.deepEqual(res, [{ category: 'Rhythm', played: 0, total: 1, percent: 0 }]);
});

test('zero Unicode emojis in JS and CSS files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../../assets/standalone/js/genre-coverage-meter.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../../features/genre-coverage-meter_pratikadamas/feature.css'), 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
});
