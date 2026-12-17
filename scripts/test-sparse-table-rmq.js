const test = require('node:test');
const assert = require('node:assert/strict');
const { SparseTable, gcd } = require('../assets/js/sparse-table-rmq.js');

test('SparseTable matches brute-force RMQ and GCD across all subranges', () => {
  const arr = [12, 6, 18, 3, 9, 27, 15, 30];
  const rmq = new SparseTable(arr, (a, b) => Math.min(a, b));
  const rgcd = new SparseTable(arr, gcd);

  for (let l = 0; l < arr.length; l++) {
    let minVal = Infinity;
    let gcdVal = 0;
    for (let r = l; r < arr.length; r++) {
      minVal = Math.min(minVal, arr[r]);
      gcdVal = gcd(gcdVal, arr[r]);
      assert.equal(rmq.query(l, r), minVal);
      assert.equal(rgcd.query(l, r), gcdVal);
    }
  }
});
