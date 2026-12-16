const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const gsm = require('../assets/js/gale-shapley-matching-lab.js');

test('guaranteed zero blocking pairs and proposer-vs-receiver optimality ordering', () => {
  const pPrefs = [
    [0, 1, 2, 3],
    [0, 1, 2, 3],
    [1, 0, 3, 2],
    [2, 3, 0, 1]
  ];
  const rPrefs = [
    [3, 2, 1, 0],
    [2, 3, 0, 1],
    [0, 1, 2, 3],
    [1, 0, 3, 2]
  ];

  const propOpt = gsm.galeShapley(pPrefs, rPrefs);
  const recvOpt = gsm.galeShapley(rPrefs, pPrefs);

  assert.equal(gsm.findBlockingPairs(propOpt.proposerMatch, pPrefs, rPrefs).length, 0);
  assert.equal(gsm.findBlockingPairs(recvOpt.receiverMatch, pPrefs, rPrefs).length, 0);

  // Every proposer prefers (or is indifferent to) proposer-optimal over receiver-optimal
  for (let p = 0; p < pPrefs.length; p++) {
    const rankProp = pPrefs[p].indexOf(propOpt.proposerMatch[p]);
    const rankRecv = pPrefs[p].indexOf(recvOpt.receiverMatch[p]);
    assert.ok(rankProp <= rankRecv, `proposer ${p} rank ${rankProp} > ${rankRecv}`);
  }
});

test('Top Trading Cycles Pareto efficiency', () => {
  const prefs = [
    [1, 0, 2],
    [0, 1, 2],
    [0, 1, 2]
  ];
  const ttc = gsm.topTradingCycles(prefs, [0, 1, 2]);
  assert.deepEqual(ttc.allocation, [1, 0, 2]);
  assert.equal(ttc.cycles.length, 2);
});

test('zero Unicode emojis in JS and CSS files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../assets/js/gale-shapley-matching-lab.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../assets/css/gale-shapley-matching-lab.css'), 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
});
