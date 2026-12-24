/**
 * Unit tests for Sound Captions (issue #2862): caption queue capping,
 * toggle persistence and duplicate-cue throttling.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const sc = require('../../features/a11y-sound-captions_chanchall26/feature.js');

function memoryStorage(initial) {
  const data = Object.assign({}, initial);
  return {
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); }
  };
}

test('normalizeCue maps known cues, custom labels and rejects bad input', () => {
  assert.deepEqual(sc.normalizeCue({ cue: 'achievement' }), { key: 'achievement', label: 'Achievement chime' });
  assert.deepEqual(sc.normalizeCue('error'), { key: 'error', label: 'Error buzz' });
  assert.equal(sc.normalizeCue({ cue: 'Timer Warning', label: 'Time is low' }).label, 'Time is low');
  assert.equal(sc.normalizeCue({ cue: 'whoosh-up' }).label, 'Whoosh up');
  assert.equal(sc.normalizeCue(null), null);
  assert.equal(sc.normalizeCue({ cue: 42 }), null);
  assert.equal(sc.normalizeCue({ cue: '***' }), null);
  assert.ok(sc.normalizeCue({ cue: 'x', label: 'a'.repeat(100) }).label.length <= 40);
});

test('queue caps visible captions and evicts the oldest', () => {
  const q = sc.createQueue({ max: 3, throttleMs: 0 });
  const cues = ['a', 'b', 'c', 'd', 'e'].map((k) => ({ key: k, label: k }));
  let evicted = [];
  cues.forEach((c, i) => { evicted = evicted.concat(q.push(c, i).evicted); });
  assert.equal(q.size(), 3);
  assert.deepEqual(q.list().map((c) => c.key), ['c', 'd', 'e']);
  assert.deepEqual(evicted.map((c) => c.key), ['a', 'b']);
  assert.equal(sc.MAX_VISIBLE, 3);
});

test('duplicate cues inside the throttle window are dropped', () => {
  const q = sc.createQueue({ max: 5, throttleMs: 1000 });
  const err = { key: 'error', label: 'Error buzz' };
  assert.equal(q.push(err, 0).accepted, true);
  assert.equal(q.push(err, 400).accepted, false);
  assert.equal(q.push({ key: 'start', label: 'Start fanfare' }, 500).accepted, true);
  assert.equal(q.push(err, 1000).accepted, true);
  assert.equal(q.size(), 3);
  assert.equal(q.push(null, 5000).accepted, false);
});

test('removed captions free queue space', () => {
  const q = sc.createQueue({ max: 2, throttleMs: 0 });
  const a = { key: 'a', label: 'a' };
  q.push(a, 0);
  q.remove(a);
  assert.equal(q.size(), 0);
});

test('toggle persistence round-trips and survives broken storage', () => {
  const store = memoryStorage();
  assert.equal(sc.loadEnabled(store), false);
  assert.equal(sc.saveEnabled(store, true), true);
  assert.equal(store.getItem(sc.STORAGE_KEY), 'true');
  assert.equal(sc.loadEnabled(store), true);
  sc.saveEnabled(store, false);
  assert.equal(sc.loadEnabled(store), false);

  const broken = {
    getItem: () => { throw new Error('denied'); },
    setItem: () => { throw new Error('denied'); }
  };
  assert.equal(sc.loadEnabled(broken), false);
  assert.equal(sc.saveEnabled(broken, true), false);
  assert.equal(sc.loadEnabled(null), false);
  assert.equal(sc.saveEnabled(null, true), false);
});

test('sound captions files contain no emojis', () => {
  const emoji = /[\u{1F300}-\u{1F9FF}\u{2600}-\u{27BF}\u{1F1E6}-\u{1F1FF}\u{1F600}-\u{1F64F}\u{1F680}-\u{1F6FF}]/u;
  ['features/a11y-sound-captions_chanchall26/feature.js', 'features/a11y-sound-captions_chanchall26/feature.css', 'scripts/tests/test-a11y-sound-captions.js'].forEach((rel) => {
    assert.equal(emoji.test(fs.readFileSync(path.join(__dirname, '../..', rel), 'utf8')), false, rel);
  });
});
