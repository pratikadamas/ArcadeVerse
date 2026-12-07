const test = require('node:test');
const assert = require('node:assert/strict');
const { createLinkCutTree } = require('../assets/js/link-cut-tree-lab.js');

test('Link-Cut Tree supports link, cut, reroot, and pathSum', () => {
  const lct = createLinkCutTree(5);
  for (let i = 0; i < 5; i++) lct.setVal(i, i + 1);
  lct.link(0, 1);
  lct.link(1, 2);
  lct.link(2, 3);
  assert.equal(lct.pathSum(0, 3), 10);

  lct.cut(1, 2);
  assert.notEqual(lct.findRoot(0), lct.findRoot(3));
  lct.link(0, 4);
  lct.link(4, 3);
  assert.equal(lct.pathSum(1, 3), 1 + 2 + 5 + 4);
});
