const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const fpr = require('../assets/js/fifo-preflow-relabel.js');

test('exact Max-Flow optimality, intermediate flow conservation, and gap heuristic', () => {
  const edges = [
    { u: 0, v: 1, cap: 16 },
    { u: 0, v: 2, cap: 13 },
    { u: 1, v: 2, cap: 10 },
    { u: 1, v: 3, cap: 12 },
    { u: 2, v: 1, cap: 4 },
    { u: 2, v: 4, cap: 14 },
    { u: 3, v: 2, cap: 9 },
    { u: 3, v: 5, cap: 20 },
    { u: 4, v: 3, cap: 7 },
    { u: 4, v: 5, cap: 4 }
  ];

  const withGap = fpr.solvePushRelabel(6, edges, 0, 5, { useGap: true });
  const noGap = fpr.solvePushRelabel(6, edges, 0, 5, { useGap: false });

  assert.equal(withGap.maxFlow, 23);
  assert.equal(noGap.maxFlow, 23);
  assert.ok(withGap.relabelCount <= noGap.relabelCount);

  for (let v = 1; v < 5; v++) {
    assert.equal(withGap.excess[v], 0, `intermediate node ${v} must have zero excess`);
  }
});

test('boundary and invalid input guards', () => {
  assert.equal(fpr.solvePushRelabel(4, [], 0, 3).maxFlow, 0);
  assert.equal(fpr.solvePushRelabel(4, [{ u: 0, v: 1, cap: 10 }], 2, 2).maxFlow, 0);
  assert.throws(() => fpr.solvePushRelabel(0, [], 0, 0), RangeError);
  assert.throws(() => fpr.solvePushRelabel(3, [], -1, 2), RangeError);
});

test('zero Unicode emojis across JS, CSS, and test files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../assets/js/fifo-preflow-relabel.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../assets/css/fifo-preflow-relabel.css'), 'utf8');
  const testSrc = fs.readFileSync(__filename, 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(testSrc), false, 'Test file must not contain Unicode emojis');
});
