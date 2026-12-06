const test = require('node:test');
const assert = require('node:assert/strict');
const Manacher = require('../assets/js/manacher-palindrome-lab.js');

test('Manacher finds exact longest palindrome for odd, even, and single-char strings', () => {
  assert.equal(Manacher.manacher('cbbd').longest, 'bb');
  assert.equal(Manacher.manacher('racecar').longest, 'racecar');
  assert.equal(Manacher.manacher('a').longest, 'a');
});
