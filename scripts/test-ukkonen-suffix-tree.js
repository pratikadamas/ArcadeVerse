const test = require('node:test');
const assert = require('node:assert/strict');
const { buildSuffixTree, containsSuffix, longestRepeatedSubstring } = require('../assets/js/ukkonen-suffix-tree.js');

test('Ukkonen suffix tree contains all suffixes and finds longest repeated substring', () => {
  const word = 'mississippi$';
  const tree = buildSuffixTree(word);
  for (let i = 0; i < word.length; i++) {
    assert.equal(containsSuffix(tree, word.slice(i)), true);
  }
  assert.equal(longestRepeatedSubstring(tree), 'issi');
});
