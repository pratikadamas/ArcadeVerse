const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const rtr = require('../../assets/standalone/js/recent-tags-rail.js');

test('case-insensitive deduplication, strict 6-item cap, and single-item removal', () => {
  const store = {};
  const mockStorage = {
    getItem: (k) => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); }
  };

  const rail = rtr.createRecentTagsStore({ storage: mockStorage });
  ['Physics', 'Puzzle', 'Rhythm', 'Arcade', 'Strategy', 'Racing'].forEach((t) => rail.add(t));
  assert.equal(rail.getAll().length, 6);

  // Adding 7th evicts oldest ('Physics')
  rail.add('Action');
  assert.equal(rail.getAll().length, 6);
  assert.equal(rail.getAll().includes('Physics'), false);

  // Reusing 'puzzle' (case-insensitive) moves it to front without duplicating
  rail.add('puzzle');
  assert.equal(rail.getAll()[0], 'puzzle');
  assert.equal(rail.getAll().length, 6);

  // Single-item removal
  rail.remove('RHYTHM');
  assert.equal(rail.getAll().length, 5);
  assert.equal(rail.getAll().includes('Rhythm'), false);
});

test('zero Unicode emojis in JS and CSS files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../../assets/standalone/js/recent-tags-rail.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../../assets/standalone/css/recent-tags-rail.css'), 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
});
