/**
 * Unit tests for ArcadeFilteredRandom (Issue #2866)
 * Run: node --test scripts/test-catalog-filtered-random.js
 */
const test = require('node:test');
const assert = require('node:assert/strict');

const R = require('../assets/js/catalog-filtered-random.js');

function games(n) {
  return Array.from({ length: n }, (_, i) => ({ id: 'g' + i, title: 'Game ' + i }));
}

function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

test('empty and invalid pools return null', () => {
  assert.equal(R.pickNext([], []), null);
  assert.equal(R.pickNext(null, []), null);
  assert.equal(R.pickNext(undefined, undefined), null);
  assert.equal(R.pickNext([{ title: 'no id' }, null], []), null);
  assert.equal(R.createPicker().pick([]), null);
});

test('single game is returned even when it repeats', () => {
  const only = games(1);
  const picker = R.createPicker();
  assert.equal(picker.pick(only).id, 'g0');
  assert.equal(picker.pick(only).id, 'g0');
});

test('never repeats the previous pick, even with two games', () => {
  const pool = games(2);
  const picker = R.createPicker({ rng: seeded(7) });
  let prev = null;
  for (let i = 0; i < 200; i++) {
    const g = picker.pick(pool);
    assert.notEqual(g.id, prev);
    prev = g.id;
  }
});

test('avoids the last picks when the pool is large enough', () => {
  const pool = games(20);
  const picker = R.createPicker({ rng: seeded(42) });
  const seen = [];
  for (let i = 0; i < 300; i++) {
    const g = picker.pick(pool);
    const recent = seen.slice(-R.HISTORY_SIZE);
    assert.ok(!recent.includes(g.id), 'repeated within history window');
    seen.push(g.id);
  }
  assert.ok(new Set(seen).size > 15, 'should reach most of the pool');
});

test('picks only from the given filtered pool', () => {
  const pool = games(6).filter((g) => Number(g.id.slice(1)) % 2 === 0);
  const picker = R.createPicker({ rng: seeded(3) });
  for (let i = 0; i < 100; i++) {
    const picked = picker.pick(pool);
    assert.ok(pool.some((g) => g.id === picked.id));
  }
});

test('pool shrinking after a pick still avoids an immediate repeat', () => {
  const picker = R.createPicker({ rng: seeded(9) });
  const first = picker.pick(games(10));
  const smaller = games(3);
  for (let i = 0; i < 50; i++) {
    const prev = picker.getHistory().slice(-1)[0];
    assert.notEqual(picker.pick(smaller).id, prev);
  }
  assert.ok(first);
});

test('pickNext does not mutate pool or history', () => {
  const pool = games(8);
  const history = ['g1', 'g2'];
  const poolCopy = JSON.stringify(pool);
  const historyCopy = history.slice();
  R.pickNext(pool, history, seeded(1));
  assert.equal(JSON.stringify(pool), poolCopy);
  assert.deepEqual(history, historyCopy);
});

test('shuffle is a permutation and survives rng edge values', () => {
  const list = [1, 2, 3, 4, 5, 6];
  const out = R.shuffle(list.slice(), () => 0.999999999);
  assert.deepEqual(out.slice().sort(), list);
  const out2 = R.shuffle(list.slice(), () => 1);
  assert.deepEqual(out2.slice().sort(), list);
  assert.deepEqual(R.shuffle([], seeded(1)), []);
  assert.deepEqual(R.shuffle([9]), [9]);
});

test('reset clears history', () => {
  const picker = R.createPicker({ rng: seeded(5) });
  picker.pick(games(5));
  assert.equal(picker.getHistory().length, 1);
  picker.reset();
  assert.equal(picker.getHistory().length, 0);
});
