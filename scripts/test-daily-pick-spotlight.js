const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const dps = require('../assets/js/daily-pick-spotlight.js');

test('same-day determinism across calls and day-to-day rotation variation', () => {
  const registry = Array.from({ length: 50 }, (_, i) => ({ id: `g${i}`, title: `Game ${i}` }));
  const day1A = dps.getDailyPick(registry, new Date('2026-12-23T01:00:00Z'));
  const day1B = dps.getDailyPick(registry, new Date('2026-12-23T23:59:59Z'));

  assert.equal(day1A.dateKey, '2026-12-23');
  assert.equal(day1A.index, day1B.index);
  assert.equal(day1A.game.id, day1B.game.id);

  const seenIndices = new Set();
  for (let d = 1; d <= 10; d++) {
    const pick = dps.getDailyPick(registry, new Date(`2026-12-${String(d).padStart(2, '0')}T12:00:00Z`));
    seenIndices.add(pick.index);
  }
  assert.ok(seenIndices.size >= 5, 'expected day-to-day rotation variation across 10 days');
});

test('empty-registry null safety', () => {
  assert.equal(dps.getDailyPick([], new Date()), null);
  assert.equal(dps.getDailyPick(null, new Date()), null);
  assert.equal(dps.getDailyPick(undefined, new Date()), null);
});

test('zero Unicode emojis in JS and CSS files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../assets/js/daily-pick-spotlight.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../assets/css/daily-pick-spotlight.css'), 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
});
