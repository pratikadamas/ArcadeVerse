const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const nwa = require('../assets/js/needleman-wunsch-align.js');

test('exact alignment score equality for Needleman-Wunsch global mode', () => {
  const opts = { mode: 'global', match: 2, mismatch: -1, gapOpen: -3, gapExtend: -1 };
  const res = nwa.alignGotoh('GATTACA', 'GCATGCU', opts);
  assert.equal(res.alignedA.length, res.alignedB.length);
  const recomputed = nwa.scoreAlignedPair(res.alignedA, res.alignedB, opts);
  assert.equal(recomputed, res.score);
});

test('exact alignment score equality for Smith-Waterman local mode', () => {
  const opts = { mode: 'local', match: 2, mismatch: -1, gapOpen: -3, gapExtend: -1 };
  const res = nwa.alignGotoh('XXXGATTACAYYY', 'ZZGATTCAWW', opts);
  assert.equal(res.alignedA.length, res.alignedB.length);
  assert.ok(res.score > 0);
  const recomputed = nwa.scoreAlignedPair(res.alignedA, res.alignedB, opts);
  assert.equal(recomputed, res.score);
});

test('boundary and empty string inputs', () => {
  const empty = nwa.alignGotoh('', '', { mode: 'global' });
  assert.equal(empty.score, 0);
  assert.equal(empty.alignedA, '');
  assert.equal(empty.alignedB, '');

  const ident = nwa.alignGotoh('ACGT', 'ACGT', { mode: 'global', match: 2 });
  assert.equal(ident.score, 8);
  assert.equal(ident.alignedA, 'ACGT');
});

test('zero Unicode emojis across JS, CSS, and test files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../assets/js/needleman-wunsch-align.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../assets/css/needleman-wunsch-align.css'), 'utf8');
  const testSrc = fs.readFileSync(__filename, 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(testSrc), false, 'Test file must not contain Unicode emojis');
});
