'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { SkipList } = require('../assets/js/skip-list-lab.js');

describe('SkipList — sorted invariant & search/delete', () => {
  it('maintains sorted order across random inserts and deletes', () => {
    const sl = new SkipList(10, 0.5, 99);
    const vals = [42, 10, 88, 5, 23, 67, 15, 91, 3];
    vals.forEach(v => sl.insert(v));
    assert.deepStrictEqual(sl.toArray(), [3, 5, 10, 15, 23, 42, 67, 88, 91]);
    assert.strictEqual(sl.search(23).found, true);
    assert.strictEqual(sl.search(99).found, false);
    assert.strictEqual(sl.delete(23), true);
    assert.strictEqual(sl.search(23).found, false);
    assert.deepStrictEqual(sl.toArray(), [3, 5, 10, 15, 42, 67, 88, 91]);
  });
});
