/**
 * Automated Unit Test Suite for ArcadeJsonStructuralDiff
 * Issue #1815 - Recursive-Descent JSON Structural Diff Tree & Query Path Evaluator Workbench
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const jsd = require('../../features/json-structural-diff_pratikadamas/feature.js');

test('Key-reordering invariance: identical objects with reordered keys produce 0 diffs', () => {
  const left = { a: 1, b: 2, nested: { x: true, y: [1, 2, 3] } };
  const right = { nested: { y: [1, 2, 3], x: true }, b: 2, a: 1 };

  const diff = jsd.diffTrees(left, right);
  const summary = jsd.summarizeDiff(diff);

  assert.equal(diff.status, jsd.DIFF_TYPES.UNCHANGED);
  assert.equal(summary.ADDED, 0);
  assert.equal(summary.REMOVED, 0);
  assert.equal(summary.MODIFIED, 0);
  assert.equal(summary.TYPE_CHANGED, 0);
  assert.deepEqual(jsd.generateRfc6902Patch(diff), []);
});

test('Detects ADDED, REMOVED, MODIFIED, and TYPE_CHANGED with exact paths and RFC 6902 patch', () => {
  const left = { title: 'Snake', score: 100, legacy: true };
  const right = { title: 'Snake', score: '100', addedFlag: 42 };

  const diff = jsd.diffTrees(left, right);
  const summary = jsd.summarizeDiff(diff);
  const patch = jsd.generateRfc6902Patch(diff);

  assert.equal(summary.ADDED, 1);
  assert.equal(summary.REMOVED, 1);
  assert.equal(summary.TYPE_CHANGED, 1);

  assert.ok(patch.some((op) => op.op === 'add' && op.path === '/addedFlag' && op.value === 42));
  assert.ok(patch.some((op) => op.op === 'remove' && op.path === '/legacy'));
  assert.ok(patch.some((op) => op.op === 'replace' && op.path === '/score' && op.value === '100'));
});

test('LCS array alignment handles insertions/deletions and key-based object array reordering', () => {
  // Primitive array LCS insertion & deletion
  const arrDiff = jsd.diffTrees([1, 2, 3, 4], [1, 99, 2, 4]);
  const arrSummary = jsd.summarizeDiff(arrDiff);
  assert.equal(arrSummary.ADDED, 1);
  assert.equal(arrSummary.REMOVED, 1);
  assert.equal(arrSummary.UNCHANGED, 3);

  // Key-based object array alignment ('id') detects reordered items without false deletes
  const leftObjs = [
    { id: 'g1', title: 'Alpha', difficulty: 'Easy' },
    { id: 'g2', title: 'Beta', difficulty: 'Hard' }
  ];
  const rightObjs = [
    { id: 'g2', title: 'Beta', difficulty: 'Insane' },
    { id: 'g1', title: 'Alpha', difficulty: 'Easy' }
  ];

  const objDiff = jsd.diffTrees(leftObjs, rightObjs, { arrayKey: 'id' });
  const objSummary = jsd.summarizeDiff(objDiff);
  assert.ok(objSummary.REORDERED >= 1, 'Moved object item must be flagged as REORDERED');
  assert.equal(objSummary.REMOVED, 0, 'Key-aligned move must not cause false REMOVED');
  assert.equal(objSummary.ADDED, 0, 'Key-aligned move must not cause false ADDED');
});

test('Recursive-descent query path evaluator supports dot paths, wildcards, slices, and $..key', () => {
  const doc = {
    station: 'ArcadeVerse',
    meta: { difficulty: 'Variable' },
    games: [
      { id: 'g1', title: 'Snake', difficulty: 'Easy' },
      { id: 'g2', title: 'Pong', difficulty: 'Medium' },
      { id: 'g3', title: 'Racer', difficulty: 'Hard' },
      { id: 'g4', title: 'Boss', difficulty: 'Insane' }
    ]
  };

  // Wildcard
  const titles = jsd.evaluateQueryPath(doc, '$.games[*].title');
  assert.deepEqual(titles.map((m) => m.value), ['Snake', 'Pong', 'Racer', 'Boss']);

  // Array slice [0:3]
  const sliced = jsd.evaluateQueryPath(doc, '$.games[0:3].id');
  assert.deepEqual(sliced.map((m) => m.value), ['g1', 'g2', 'g3']);

  // Recursive descent $..difficulty
  const diffs = jsd.evaluateQueryPath(doc, '$..difficulty');
  assert.equal(diffs.length, 5);
  assert.ok(diffs.some((m) => m.value === 'Variable'));
  assert.ok(diffs.some((m) => m.value === 'Insane'));
});

test('Ensures zero Unicode emojis across all json-structural-diff files', () => {
  const emojiRegex = /[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F1E6}-\u{1F1FF}\u{1F600}-\u{1F64F}\u{1F680}-\u{1F6FF}]/u;

  const filesToCheck = [
    'features/json-structural-diff_pratikadamas/feature.js',
    'features/json-structural-diff_pratikadamas/feature.css',
    'scripts/tests/test-json-structural-diff.js'
  ];

  for (const relPath of filesToCheck) {
    const fullPath = path.join(__dirname, '../..', relPath);
    const content = fs.readFileSync(fullPath, 'utf8');
    assert.equal(emojiRegex.test(content), false, `Found forbidden Unicode emoji in ${relPath}`);
  }
});
