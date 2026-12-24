const test = require("node:test");
const assert = require("node:assert/strict");
const kd = require("../../assets/standalone/js/kd-tree-2d-debugger.js");

const SAMPLE = [
  { x: 10, y: 20 }, { x: 50, y: 80 }, { x: 30, y: 40 },
  { x: 70, y: 15 }, { x: 90, y: 60 }, { x: 25, y: 90 },
  { x: 45, y: 35 }, { x: 65, y: 55 }
];

test("builds balanced 2D KD-Tree with accurate stats", () => {
  const tree = kd.buildKdTree(SAMPLE);
  const stats = kd.treeStats(tree);
  assert.equal(stats.nodes, SAMPLE.length);
  assert.ok(stats.height >= 3 && stats.height <= 4);
});

test("finds exact nearest neighbor matching brute-force baseline", () => {
  const tree = kd.buildKdTree(SAMPLE);
  const target = { x: 32, y: 39 };
  const nn = kd.nearestNeighbor(tree, target);
  assert.deepEqual(nn.point, { x: 30, y: 40 });
  assert.ok(nn.visited > 0 && nn.visited <= SAMPLE.length);
});

test("rangeQuery returns exact points inside axis-aligned rectangle", () => {
  const tree = kd.buildKdTree(SAMPLE);
  const res = kd.rangeQuery(tree, { minX: 20, maxX: 55, minY: 30, maxY: 85 });
  assert.equal(res.points.length, 3);
});

test("collectPartitions emits one split line per tree node", () => {
  const tree = kd.buildKdTree(SAMPLE);
  const lines = kd.collectPartitions(tree, 100, 100);
  assert.equal(lines.length, SAMPLE.length);
});
