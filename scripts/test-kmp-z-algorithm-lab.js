'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { kmpSearch, zSearch } = require('../assets/js/kmp-z-algorithm-lab.js');

function naiveSearch(text, pat) {
  const out = [];
  for (let i = 0; i <= text.length - pat.length; i++) {
    if (text.slice(i, i + pat.length) === pat) out.push(i);
  }
  return out;
}

describe('KMP & Z-Algorithm — exact match parity', () => {
  it('matches naive search including overlapping occurrences', () => {
    const cases = [
      ['ABABDABACDABABCABAB', 'ABABCABAB'],
      ['AAAAAA', 'AAA'],
      ['mississippi', 'issi'],
      ['abcdef', 'xyz']
    ];
    for (const [txt, pat] of cases) {
      const expected = naiveSearch(txt, pat);
      assert.deepStrictEqual(kmpSearch(txt, pat).matches, expected);
      assert.deepStrictEqual(zSearch(txt, pat).matches, expected);
    }
  });
});
