const test = require('node:test');
const assert = require('node:assert/strict');
const Myers = require('../assets/js/myers-diff-lab.js');

test('Myers diff computes minimal edit distance D and lossless patch reconstruction', () => {
  const a = ['A', 'B', 'C', 'A', 'B', 'B', 'A'];
  const b = ['C', 'B', 'A', 'B', 'A', 'C'];
  const res = Myers.computeMyersDiff(a, b);
  assert.equal(res.distance, 5);
  assert.deepEqual(Myers.applyDiff(a, res.ops), b);
});

test('Myers unified hunks format @@ headers and handle identical inputs', () => {
  const same = ['one', 'two', 'three'];
  const diffSame = Myers.computeMyersDiff(same, same);
  assert.equal(diffSame.distance, 0);
  assert.equal(Myers.formatUnifiedHunks(diffSame.ops, 2).length, 0);

  const modified = ['one', 'two-edited', 'three', 'four'];
  const diffMod = Myers.computeMyersDiff(same, modified);
  assert.deepEqual(Myers.applyDiff(same, diffMod.ops), modified);
  const hunks = Myers.formatUnifiedHunks(diffMod.ops, 1);
  assert.equal(hunks.length, 1);
  assert.ok(hunks[0].header.startsWith('@@ -'));
});
