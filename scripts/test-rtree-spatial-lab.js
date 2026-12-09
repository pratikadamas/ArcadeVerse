const test = require('node:test');
const assert = require('node:assert/strict');
const { createRTree, intersects } = require('../assets/js/rtree-spatial-lab.js');

test('R-Tree range query matches linear scan exactly', () => {
  const rt = createRTree(3);
  const rects = [];
  for (let i = 0; i < 15; i++) {
    const r = { id: i, minX: (i * 7) % 50, minY: (i * 11) % 50, maxX: ((i * 7) % 50) + 10, maxY: ((i * 11) % 50) + 10 };
    rects.push(r);
    rt.insert(r);
  }
  const q = { minX: 12, minY: 12, maxX: 35, maxY: 35 };
  const treeHits = rt.search(q).map((r) => r.id).sort((a, b) => a - b);
  const linearHits = rects.filter((r) => intersects(r, q)).map((r) => r.id).sort((a, b) => a - b);
  assert.deepEqual(treeHits, linearHits);
});
