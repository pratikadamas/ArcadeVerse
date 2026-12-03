'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { WeightedGridPathfinder } = require('../assets/js/bidirectional-astar-lab.js');

describe('WeightedGridPathfinder — optimal path cost parity', () => {
  it('Dijkstra, A*, and Bidirectional A* find identical optimal cost on weighted maze', () => {
    const weights = [
      [1, 1, 5, 1, 1],
      [1, Infinity, 5, Infinity, 1],
      [1, 1, 1, 5, 1],
      [5, 5, 1, 1, 1]
    ];
    const pf = new WeightedGridPathfinder(5, 4, weights);
    const start = { x: 0, y: 0 }, goal = { x: 4, y: 3 };
    const d = pf.solveUnidirectional(start, goal, false);
    const a = pf.solveUnidirectional(start, goal, true, 'manhattan');
    const b = pf.solveBidirectionalAStar(start, goal, 'manhattan');
    assert.strictEqual(d.cost, a.cost);
    assert.strictEqual(a.cost, b.cost);
    assert.ok(d.cost < Infinity);
  });
});
