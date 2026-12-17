const test = require('node:test');
const assert = require('node:assert/strict');
const { partitionNavLinks } = require('../assets/js/navbar-priority-overflow.js');

test('partitionNavLinks keeps all items visible when container fits', () => {
  const res = partitionNavLinks([80, 90, 70], 300, 88, 8);
  assert.deepEqual(res.visibleIndices, [0, 1, 2]);
  assert.deepEqual(res.overflowIndices, []);
});

test('partitionNavLinks moves excess items into overflow at tablet width', () => {
  const res = partitionNavLinks([100, 100, 100, 100], 310, 88, 8);
  assert.deepEqual(res.visibleIndices, [0, 1]);
  assert.deepEqual(res.overflowIndices, [2, 3]);
});

test('partitionNavLinks handles empty input safely', () => {
  const res = partitionNavLinks([], 300, 88, 8);
  assert.deepEqual(res, { visibleIndices: [], overflowIndices: [] });
});
