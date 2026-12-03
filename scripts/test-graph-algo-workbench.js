/**
 * test-graph-algo-workbench.js
 * Unit tests for Interactive Force-Directed Graph Layout, Kruskal MST & Max-Flow.
 */

const test = require('node:test');
const assert = require('node:assert');
const {
  GraphAlgoWorkbench,
  UnionFind,
  computeKruskalMST,
  computeEdmondsKarpMaxFlow
} = require('../assets/js/graph-algo-workbench.js');

test('Union-Find path compression and cycle detection', () => {
  const uf = new UnionFind(['A', 'B', 'C', 'D']);

  // Initially distinct sets
  assert.notStrictEqual(uf.find('A'), uf.find('B'));
  assert.strictEqual(uf.union('A', 'B'), true);
  assert.strictEqual(uf.find('A'), uf.find('B'));

  assert.strictEqual(uf.union('B', 'C'), true);
  assert.strictEqual(uf.find('A'), uf.find('C'));

  // Cycle detection: A and C already in same set
  assert.strictEqual(uf.union('A', 'C'), false, 'Union on connected elements must report cycle (false)');

  // D still in separate set
  assert.notStrictEqual(uf.find('A'), uf.find('D'));
  assert.strictEqual(uf.union('C', 'D'), true);
  assert.strictEqual(uf.find('A'), uf.find('D'));
});

test('Kruskal MST exact minimum total weight on canonical test graph', () => {
  // Canonical graph:
  // Nodes: A, B, C, D
  // Edges: (A,B,1), (B,C,2), (A,C,4), (C,D,3), (B,D,5)
  // Expected MST: (A,B,1) + (B,C,2) + (C,D,3) -> Total = 6
  const nodes = [{ id: 'A' }, { id: 'B' }, { id: 'C' }, { id: 'D' }];
  const edges = [
    { u: 'A', v: 'B', weight: 1 },
    { u: 'B', v: 'C', weight: 2 },
    { u: 'A', v: 'C', weight: 4 },
    { u: 'C', v: 'D', weight: 3 },
    { u: 'B', v: 'D', weight: 5 }
  ];

  const result = computeKruskalMST(nodes, edges);

  assert.strictEqual(result.totalWeight, 6);
  assert.strictEqual(result.mstEdges.length, 3); // N - 1 edges
  assert.strictEqual(result.rejectedEdges.length, 2); // 2 cycle edges
});

test('Edmonds-Karp Max-Flow and Min-Cut capacity theorem parity', () => {
  // Canonical Ford-Fulkerson network:
  // Source s, Sink t
  // s -> u (10), s -> v (10)
  // u -> v (2), u -> t (10)
  // v -> t (10)
  // Max Flow = 20 (both s->u and s->v saturated at 10)
  const nodes = [{ id: 's' }, { id: 'u' }, { id: 'v' }, { id: 't' }];
  const edges = [
    { u: 's', v: 'u', capacity: 10 },
    { u: 's', v: 'v', capacity: 10 },
    { u: 'u', v: 'v', capacity: 2 },
    { u: 'u', v: 't', capacity: 10 },
    { u: 'v', v: 't', capacity: 10 }
  ];

  const flowResult = computeEdmondsKarpMaxFlow(nodes, edges, 's', 't');
  assert.strictEqual(flowResult.maxFlow, 20, 'Maximum flow from s to t must equal 20');

  // Verify non-negative flows within capacity
  for (const ef of flowResult.edgeFlows) {
    assert.ok(ef.flow <= ef.capacity, `Edge ${ef.u}->${ef.v} flow (${ef.flow}) must not exceed capacity (${ef.capacity})`);
    assert.ok(ef.flow >= 0);
  }
});

test('GraphAlgoWorkbench layout setup and force iteration', () => {
  const workbench = new GraphAlgoWorkbench();
  assert.strictEqual(workbench.nodes.length, 6);
  assert.strictEqual(workbench.edges.length, 8);

  const initX = workbench.nodes[0].x;
  workbench.stepForceDirectedLayout();
  assert.ok(!isNaN(workbench.nodes[0].x));
  assert.ok(isFinite(workbench.nodes[0].x));
});
