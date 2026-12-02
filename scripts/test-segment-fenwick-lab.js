'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { FenwickTree, LazySegmentTree } = require('../assets/js/segment-fenwick-lab.js');

describe('FenwickTree & LazySegmentTree — 100% parity against naive O(N) array', () => {
  it('matches naive array across randomized point/range updates and queries', () => {
    const n = 16;
    const naive = new Array(n).fill(0);
    const ft = new FenwickTree(n);
    const st = new LazySegmentTree(naive);

    let seed = 77;
    const rand = (m) => { seed = (1664525 * seed + 1013904223) >>> 0; return seed % m; };

    for (let step = 0; step < 60; step++) {
      const idx = rand(n);
      const delta = rand(21) - 10;
      naive[idx] += delta;
      ft.add(idx, delta);
      st.rangeAdd(idx, idx, delta);

      const l = rand(n), r = l + rand(n - l);
      const expectedSum = naive.slice(l, r + 1).reduce((a, b) => a + b, 0);
      const expectedMin = Math.min(...naive.slice(l, r + 1));

      assert.strictEqual(ft.rangeSum(l, r), expectedSum);
      assert.strictEqual(st.rangeSum(l, r), expectedSum);
      assert.strictEqual(st.rangeMin(l, r), expectedMin);
    }
  });
});
