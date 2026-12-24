const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const sts = require('../../assets/standalone/js/search-typo-suggest.js');

test('exact transposition distance ("ab" <-> "ba" = 1) and threshold pruning', () => {
  assert.equal(sts.damerauLevenshtein('ab', 'ba', 2), 1);
  assert.equal(sts.damerauLevenshtein('monotpye', 'monotype', 2), 1);
  assert.equal(sts.damerauLevenshtein('abcdef', 'xyz', 2), Infinity);
});

test('zero-match ranking stability and max-3 cap', () => {
  const registry = [
    { title: 'Monotype Caster', author: 'Alice' },
    { title: 'Monotype', author: 'Bob' },
    { title: 'Lantern Slide', author: 'Charlie' },
    { title: 'Laser Grid', author: 'Dana' }
  ];
  const res = sts.suggestMatches('monotpye', registry, { maxDist: 2, maxResults: 3 });
  assert.equal(res.length, 1);
  assert.equal(res[0].label, 'Monotype');
  assert.equal(res[0].distance, 1);

  assert.deepEqual(sts.suggestMatches('zzzzzzzzz', registry), []);
});

test('zero Unicode emojis in JS and CSS files', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const jsSrc = fs.readFileSync(path.join(__dirname, '../../assets/standalone/js/search-typo-suggest.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(__dirname, '../../assets/standalone/css/search-typo-suggest.css'), 'utf8');
  assert.equal(emojiRe.test(jsSrc), false, 'JS file must not contain Unicode emojis');
  assert.equal(emojiRe.test(cssSrc), false, 'CSS file must not contain Unicode emojis');
});
