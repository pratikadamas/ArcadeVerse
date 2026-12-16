const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const hmmLab = require('../assets/js/hmm-viterbi-trellis.js');

test('numerical underflow-free logSumExp normalization', () => {
  const lse = hmmLab.logSumExp([-1000, -1001, -1002]);
  assert.ok(Number.isFinite(lse), 'logSumExp must not underflow to -Infinity');
  assert.ok(Math.abs(lse - (-1000 + Math.log(1 + Math.exp(-1) + Math.exp(-2)))) < 1e-12);
});

test('posterior marginal row sums equal 1.0', () => {
  const hmm = {
    pi: [0.6, 0.4],
    A: [[0.7, 0.3], [0.4, 0.6]],
    B: [[0.5, 0.4, 0.1], [0.1, 0.3, 0.6]]
  };
  const obs = [0, 1, 2, 2, 1, 0];
  const fb = hmmLab.forwardBackward(hmm, obs);
  for (let t = 0; t < obs.length; t++) {
    const rowSum = fb.gamma[t][0] + fb.gamma[t][1];
    assert.ok(Math.abs(rowSum - 1.0) < 1e-9, `expected gamma[${t}] sum 1.0, got ${rowSum}`);
  }
});

test('monotonic EM log-likelihood ascent across Baum-Welch steps', () => {
  let hmm = {
    pi: [0.5, 0.5],
    A: [[0.6, 0.4], [0.3, 0.7]],
    B: [[0.5, 0.3, 0.2], [0.2, 0.3, 0.5]]
  };
  const obs = [0, 0, 1, 2, 2, 2, 1, 0, 0];
  let prevLL = hmmLab.forwardBackward(hmm, obs).logLikelihood;

  for (let step = 0; step < 5; step++) {
    const next = hmmLab.baumWelchStep(hmm, obs);
    assert.ok(next.logLikelihood >= prevLL - 1e-9, `expected LL ascent: ${next.logLikelihood} >= ${prevLL}`);
    prevLL = next.logLikelihood;
    hmm = next;
  }
});

test('zero Unicode emojis in JS and CSS files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../assets/js/hmm-viterbi-trellis.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../assets/css/hmm-viterbi-trellis.css'), 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
});
