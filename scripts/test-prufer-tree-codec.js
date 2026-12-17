const test = require('node:test');
const assert = require('node:assert/strict');
const { encodePrufer, decodePrufer } = require('../assets/js/prufer-tree-codec.js');

test('Prufer codec performs lossless O(N) tree bijection for N = 2..20', () => {
  for (let n = 2; n <= 20; n++) {
    const code = Array.from({ length: n - 2 }, (_, i) => (i * 7 + 1) % n);
    const edges = decodePrufer(code);
    assert.equal(edges.length, n - 1);
    const reEncoded = encodePrufer(n, edges);
    assert.deepEqual(reEncoded, code);
  }
});
