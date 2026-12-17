const test = require('node:test');
const assert = require('node:assert/strict');
const { boruvkaMst, kruskalMst } = require('../assets/js/boruvka-parallel-mst.js');

test('Boruvka MST matches Kruskal total weight in O(log V) contraction rounds', () => {
  const edges = [
    { u: 0, v: 1, w: 4 }, { u: 0, v: 2, w: 2 }, { u: 1, v: 2, w: 1 },
    { u: 1, v: 3, w: 5 }, { u: 2, v: 3, w: 8 }, { u: 2, v: 4, w: 10 },
    { u: 3, v: 4, w: 2 }, { u: 3, v: 5, w: 6 }, { u: 4, v: 5, w: 3 }
  ];
  const b = boruvkaMst(6, edges);
  const k = kruskalMst(6, edges);
  assert.equal(b.totalWeight, k.totalWeight);
  assert.ok(b.rounds <= Math.ceil(Math.log2(6)));
});
