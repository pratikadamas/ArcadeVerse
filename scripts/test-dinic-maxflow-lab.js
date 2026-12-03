'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { DinicSolver } = require('../assets/js/dinic-maxflow-lab.js');

describe('DinicSolver — Max-Flow Min-Cut theorem', () => {
  it('Max-Flow equals sum of Min-Cut capacities', () => {
    const g = new DinicSolver(6);
    g.addEdge(0, 1, 16); g.addEdge(0, 2, 13);
    g.addEdge(1, 2, 10); g.addEdge(1, 3, 12);
    g.addEdge(2, 1, 4);  g.addEdge(2, 4, 14);
    g.addEdge(3, 2, 9);  g.addEdge(3, 5, 20);
    g.addEdge(4, 3, 7);  g.addEdge(4, 5, 4);

    const mf = g.maxFlow(0, 5);
    assert.strictEqual(mf, 23);

    const { cutEdges } = g.minCut(0);
    const cutCap = cutEdges.reduce((s, e) => s + e.cap, 0);
    assert.strictEqual(cutCap, mf);
  });
});
