'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { BloomFilter, CountMinSketch, HyperLogLog } = require('../assets/js/probabilistic-ds-lab.js');

describe('BloomFilter — zero false negatives', () => {
  it('never returns false for inserted items', () => {
    const bf = new BloomFilter(512, 4);
    const items = Array.from({ length: 50 }, (_, i) => `item-${i}`);
    items.forEach(x => bf.add(x));
    for (const x of items) assert.strictEqual(bf.has(x), true);
  });
});

describe('CountMinSketch — upper-bound guarantee', () => {
  it('estimate is always >= exact frequency', () => {
    const cms = new CountMinSketch(4, 64);
    const exact = new Map();
    for (let i = 0; i < 100; i++) {
      const k = `k${i % 15}`;
      cms.add(k, 1);
      exact.set(k, (exact.get(k) || 0) + 1);
    }
    for (const [k, cnt] of exact.entries()) {
      assert.ok(cms.estimate(k) >= cnt);
    }
  });
});

describe('HyperLogLog — cardinality estimation', () => {
  it('estimates cardinality within reasonable error', () => {
    const hll = new HyperLogLog(6);
    for (let i = 0; i < 200; i++) hll.add(`user-${i}`);
    const est = hll.count();
    assert.ok(est > 100 && est < 350, `HLL estimate ${est} out of expected range`);
  });
});
