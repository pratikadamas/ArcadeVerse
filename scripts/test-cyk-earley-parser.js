const test = require('node:test');
const assert = require('node:assert/strict');
const { cykParse } = require('../assets/js/cyk-earley-parser.js');

test('CYK parser accepts valid strings, rejects invalid, and counts ambiguous trees', () => {
  const ambig = {
    E: [['E', 'E'], ['a']],
  };
  assert.equal(cykParse(['a', 'a', 'a'], ambig, 'E').trees, 2);
  assert.equal(cykParse(['b'], ambig, 'E').accepted, false);
});
