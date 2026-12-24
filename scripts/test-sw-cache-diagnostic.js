'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
  formatBytes,
  inspectCacheBuckets,
  deleteCacheBucket
} = require('../assets/js/sw-cache-diagnostic.js');

test('formatBytes formats byte sizes cleanly', () => {
  assert.equal(formatBytes(0), '0 B');
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(1536), '1.5 KB');
  assert.equal(formatBytes(2 * 1024 * 1024), '2.0 MB');
});

test('inspectCacheBuckets falls back safely when CacheStorage is unavailable', async () => {
  const res = await inspectCacheBuckets(null, 'v2');
  assert.equal(res.supported, false);
  assert.deepEqual(res.buckets, []);
  assert.equal(res.totalEntries, 0);
});

test('inspectCacheBuckets and deleteCacheBucket work with mock CacheStorage', async () => {
  const store = new Map([
    ['av-cache-v1', ['a.js', 'b.css']],
    ['av-cache-v2', ['c.js']]
  ]);
  const mockCaches = {
    keys: async () => Array.from(store.keys()),
    open: async (name) => ({ keys: async () => store.get(name) || [] }),
    delete: async (name) => store.delete(name)
  };

  const report = await inspectCacheBuckets(mockCaches, 'v2');
  assert.equal(report.supported, true);
  assert.equal(report.totalEntries, 3);
  assert.equal(report.buckets[0].stale, true);
  assert.equal(report.buckets[1].stale, false);

  const deleted = await deleteCacheBucket(mockCaches, 'av-cache-v1');
  assert.equal(deleted, true);
  const after = await inspectCacheBuckets(mockCaches, 'v2');
  assert.equal(after.buckets.length, 1);
});

test('Invalid inputs throw descriptive errors', () => {
  assert.throws(() => formatBytes(-1));
  assert.throws(() => formatBytes(NaN));
});

test('Source files contain zero Unicode emojis', () => {
  const files = [
    path.join(__dirname, '../assets/js/sw-cache-diagnostic.js'),
    path.join(__dirname, '../assets/css/sw-cache-diagnostic.css'),
    path.join(__dirname, 'test-sw-cache-diagnostic.js')
  ];
  const emojiRegex = /\p{Extended_Pictographic}/u;
  for (const f of files) {
    const content = fs.readFileSync(f, 'utf8');
    assert.equal(emojiRegex.test(content), false, `Emoji found in ${f}`);
  }
});
