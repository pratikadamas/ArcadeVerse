const test = require('node:test');
const assert = require('node:assert/strict');
const { computeScrollProgress, findActiveHeadingIndex } = require('../assets/js/docs-reading-rail.js');

test('Docs reading rail clamps progress [0, 1] and selects active heading', () => {
  assert.equal(computeScrollProgress(0, 1000, 500), 0);
  assert.equal(computeScrollProgress(250, 1000, 500), 0.5);
  assert.equal(computeScrollProgress(999, 1000, 500), 1);
  assert.equal(computeScrollProgress(100, 400, 500), 0);

  const headings = [{ top: 0 }, { top: 300 }, { top: 700 }];
  assert.equal(findActiveHeadingIndex(headings, 250, 80), 1);
  assert.equal(findActiveHeadingIndex([], 100, 80), -1);
});
