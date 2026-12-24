const test = require('node:test');
const assert = require('node:assert/strict');
const badge = require('../../features/last-visit-new-badge_arnavgoel17/feature.js');

function createStorage(initial = {}) {
  const data = { ...initial };
  return {
    data,
    getItem(key) { return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null; },
    setItem(key, value) { data[key] = String(value); },
  };
}

test('computeDelta returns a non-negative delta for valid stored counts', () => {
  assert.equal(badge.computeDelta(120, 100), 20);
  assert.equal(badge.computeDelta(100, 100), 0);
  assert.equal(badge.computeDelta(80, 100), 0);
  assert.equal(badge.computeDelta(105, '100'), 5);
  assert.equal(badge.computeDelta(0, -5), 0);
  assert.equal(badge.parseSeenCount('12'), 12);
  assert.equal(badge.parseSeenCount('12.9'), 12);
});

test('computeDelta ignores invalid stored counts and clamps bad lengths', () => {
  for (const bad of [null, undefined, '', 'abc', '-1', NaN, {}, [], true]) {
    assert.equal(badge.parseSeenCount(bad), null, `expected null for ${String(bad)}`);
    assert.equal(badge.computeDelta(50, bad), 0);
  }
  assert.equal(badge.computeDelta(-10, 0), 0);
  assert.equal(badge.computeDelta(NaN, 0), 0);
});

test('first visit establishes a silent baseline and reports zero new additions', () => {
  const storage = createStorage();
  assert.equal(badge.isFirstVisit(storage), true);
  assert.equal(badge.readSeenCount(storage), null);

  const baseline = badge.ensureBaseline(140, storage);
  assert.equal(baseline, 140);
  assert.equal(storage.data[badge.STORAGE_KEY], '140');
  assert.equal(badge.isFirstVisit(storage), false);
  assert.equal(badge.getDelta(140, storage), 0);
  assert.equal(badge.getDelta(150, storage), 10);
});

test('invalid stored values are treated as a first visit baseline', () => {
  for (const raw of ['oops', '-4', '']) {
    const storage = createStorage({ [badge.STORAGE_KEY]: raw });
    assert.equal(badge.isFirstVisit(storage), true);
    badge.ensureBaseline(25, storage);
    assert.equal(storage.data[badge.STORAGE_KEY], '25');
    assert.equal(badge.getDelta(25, storage), 0);
  }
});

test('markSeen resets the delta to zero and stores the current count', () => {
  const storage = createStorage({ [badge.STORAGE_KEY]: '90' });
  assert.equal(badge.getDelta(95, storage), 5);

  const saved = badge.markSeen(95, storage);
  assert.equal(saved, 95);
  assert.equal(storage.data[badge.STORAGE_KEY], '95');
  assert.equal(badge.getDelta(95, storage), 0);
  assert.equal(badge.getDelta(94, storage), 0);
  assert.equal(badge.getDelta(96, storage), 1);

  // Resetting with a smaller count never creates a negative delta on shrink.
  badge.markSeen(60, storage);
  assert.equal(badge.getDelta(50, storage), 0);
  assert.equal(badge.getDelta(61, storage), 1);
});

test('missing storage stays safe and markSeen still returns a normalized baseline', () => {
  const broken = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
  assert.equal(badge.readSeenCount(broken), null);
  assert.equal(badge.markSeen(42, broken), 42);
  assert.equal(badge.markSeen(-3, broken), 0);
  assert.equal(badge.ensureBaseline(12, broken), 12);
});
