const test = require('node:test');
const assert = require('node:assert/strict');
const { schoolbookMul, karatsubaMul } = require('../assets/js/karatsuba-toom3-tree.js');

test('Karatsuba polynomial multiplication matches Schoolbook bit-exactly', () => {
  const a = [3, 1, 4, 1, 5, 9, 2, 6];
  const b = [2, 7, 1, 8, 2, 8, 1, 8];
  const expected = schoolbookMul(a, b);
  const actual = karatsubaMul(a, b);
  for (let i = 0; i < expected.length; i += 1) {
    assert.equal(actual[i] || 0, expected[i]);
  }
});
