const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const csf = require('../assets/js/capacity-scaling-flow.js');

test('exact Max-Flow Min-Cut optimality and Delta halving phases', () => {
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

  const scaled = csf.computeMaxFlowCapacityScaling(6, edges, 0, 5);
  const unscaled = csf.computeMaxFlowUnscaled(6, edges, 0, 5);

  assert.equal(scaled.maxFlow, 23);
  assert.equal(scaled.minCutCapacity, 23);
  assert.equal(unscaled.maxFlow, 23);
  assert.equal(scaled.initialDelta, 16); // 2^floor(log2(20)) = 16
  assert.deepEqual(scaled.phases.map((p) => p.delta), [16, 8, 4, 2, 1]);
});

test('boundary and invalid input guards', () => {
  assert.equal(csf.computeMaxFlowCapacityScaling(4, [], 0, 3).maxFlow, 0);
  assert.equal(csf.computeMaxFlowCapacityScaling(4, [{ u: 0, v: 1, cap: 10 }], 2, 2).maxFlow, 0);
  assert.throws(() => csf.computeMaxFlowCapacityScaling(0, [], 0, 0), RangeError);
  assert.throws(() => csf.computeMaxFlowCapacityScaling(3, [], -1, 2), RangeError);
});

test('zero Unicode emojis across JS, CSS, and test files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../assets/js/capacity-scaling-flow.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../assets/css/capacity-scaling-flow.css'), 'utf8');
  const testSrc = fs.readFileSync(__filename, 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(testSrc), false, 'Test file must not contain Unicode emojis');
});
