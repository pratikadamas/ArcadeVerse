const test = require('node:test');
const assert = require('node:assert');
const { MinCostMaxFlow, buildAssignment, extractAssignment, PRESETS } = require('../assets/js/min-cost-max-flow-lab.js');

function rng(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Reference 1: plain Edmonds-Karp on a capacity matrix (ignores costs).
function edmondsKarp(n, edges, s, t) {
  const c = Array.from({ length: n }, () => new Array(n).fill(0));
  for (const e of edges) c[e.u][e.v] += e.cap;
  let flow = 0;
  for (;;) {
    const parent = new Array(n).fill(-1);
    parent[s] = s;
    const q = [s];
    while (q.length && parent[t] === -1) {
      const u = q.shift();
      for (let v = 0; v < n; v++) {
        if (parent[v] === -1 && c[u][v] > 0) {
          parent[v] = u;
          q.push(v);
        }
      }
    }
    if (parent[t] === -1) return flow;
    let b = Infinity;
    for (let v = t; v !== s; v = parent[v]) b = Math.min(b, c[parent[v]][v]);
    for (let v = t; v !== s; v = parent[v]) {
      c[parent[v]][v] -= b;
      c[v][parent[v]] += b;
    }
    flow += b;
  }
}

// Reference 2: exhaustive search over every matching of a (possibly sparse,
// possibly rectangular) bipartite cost matrix. Best = most pairs, then least cost.
function bruteForce(matrix) {
  const R = matrix.length;
  const C = matrix[0].length;
  let best = { size: -1, cost: Infinity };
  const used = new Array(C).fill(false);
  (function go(i, size, cost) {
    if (i === R) {
      if (size > best.size || (size === best.size && cost < best.cost)) best = { size: size, cost: cost };
      return;
    }
    go(i + 1, size, cost);
    for (let j = 0; j < C; j++) {
      if (used[j] || matrix[i][j] === null) continue;
      used[j] = true;
      go(i + 1, size + 1, cost + matrix[i][j]);
      used[j] = false;
    }
  })(0, 0, 0);
  return best;
}

// Reference 3: Bellman-Ford negative-cycle test on the final residual graph.
// A max flow is min-cost exactly when this finds no negative cycle.
function hasNegativeResidualCycle(g) {
  const dist = new Array(g.n).fill(0);
  for (let pass = 0; pass <= g.n; pass++) {
    let changed = false;
    for (let e = 0; e < g.to.length; e++) {
      if (g.cap[e] > 0 && dist[g.from[e]] + g.cost[e] < dist[g.to[e]]) {
        dist[g.to[e]] = dist[g.from[e]] + g.cost[e];
        changed = true;
      }
    }
    if (!changed) return false;
  }
  return true;
}

function randomNetwork(rand, n, m, allowNegative) {
  // cost = pot[v] - pot[u] + slack with slack >= 0 gives non-negative reduced
  // costs, so costs can be negative while the input has no negative cycle.
  const pot = Array.from({ length: n }, () => (allowNegative ? Math.floor(rand() * 7) : 0));
  const edges = [];
  for (let k = 0; k < m; k++) {
    const u = Math.floor(rand() * n);
    let v = Math.floor(rand() * n);
    if (u === v) v = (v + 1) % n;
    edges.push({ u: u, v: v, cap: Math.floor(rand() * 5), cost: pot[v] - pot[u] + Math.floor(rand() * 6) });
  }
  return edges;
}

function build(n, edges) {
  const g = new MinCostMaxFlow(n);
  const ids = edges.map((e) => g.addEdge(e.u, e.v, e.cap, e.cost));
  return { g: g, ids: ids };
}

function checkFlowInvariants(g, ids, edges, s, t) {
  const net = new Array(g.n).fill(0);
  let cost = 0;
  edges.forEach((e, k) => {
    const f = g.flowOn(ids[k]);
    assert.ok(f >= 0 && f <= e.cap, 'capacity respected on edge ' + k);
    net[e.u] -= f;
    net[e.v] += f;
    cost += f * e.cost;
  });
  for (let v = 0; v < g.n; v++) {
    if (v !== s && v !== t) assert.strictEqual(net[v], 0, 'conservation at node ' + v);
  }
  assert.strictEqual(net[t], g.flow, 'sink receives total flow');
  assert.strictEqual(0 - net[s], g.flow, 'source emits total flow');
  assert.strictEqual(cost, g.totalCost, 'total cost equals sum(flow * cost)');
}

test('bipartite assignment matches brute-force permutations (square matrices)', () => {
  const rand = rng(11);
  for (let trial = 0; trial < 60; trial++) {
    const n = 2 + Math.floor(rand() * 4);
    const m = [];
    for (let i = 0; i < n; i++) {
      m.push([]);
      for (let j = 0; j < n; j++) m[i].push(Math.floor(rand() * 20) - 5);
    }
    const b = buildAssignment(m);
    const res = b.graph.solve(b.source, b.sink);
    const ref = bruteForce(m);
    assert.strictEqual(res.flow, n);
    assert.strictEqual(res.cost, ref.cost, 'trial ' + trial + ' optimal cost');
    const match = extractAssignment(b);
    assert.strictEqual(new Set(match).size, n, 'matching is a permutation');
    assert.strictEqual(match.reduce((acc, j, i) => acc + m[i][j], 0), res.cost);
  }
});

test('sparse and rectangular bipartite instances: max matching size then min cost', () => {
  const rand = rng(23);
  for (let trial = 0; trial < 80; trial++) {
    const R = 1 + Math.floor(rand() * 4);
    const C = 1 + Math.floor(rand() * 4);
    const m = [];
    for (let i = 0; i < R; i++) {
      m.push([]);
      for (let j = 0; j < C; j++) m[i].push(rand() < 0.35 ? null : Math.floor(rand() * 15));
    }
    const b = buildAssignment(m);
    const res = b.graph.solve(b.source, b.sink);
    const ref = bruteForce(m);
    assert.strictEqual(res.flow, ref.size, 'trial ' + trial + ' matching size');
    assert.strictEqual(res.cost, ref.cost, 'trial ' + trial + ' cost');
  }
});

test('refund preset: second augmentation uses a negative reverse edge and stays optimal', () => {
  const m = [[1, 2], [1, 9]];
  const b = buildAssignment(m);
  const first = b.graph.step(b.source, b.sink);
  assert.strictEqual(first.pathCost, 1);
  assert.deepStrictEqual(first.refunds, []);
  const second = b.graph.step(b.source, b.sink);
  assert.strictEqual(second.refunds.length, 1, 'one refunded edge');
  assert.ok(second.refunds.every((e) => b.graph.cost[e] < 0), 'refund edge has negative cost');
  assert.strictEqual(second.pathCost, 2);
  assert.strictEqual(b.graph.totalCost, 3);
  assert.deepStrictEqual(extractAssignment(b), [1, 0]);
  assert.strictEqual(b.graph.step(b.source, b.sink), null);
  assert.strictEqual(b.graph.done, true);
});

test('augmenting path costs never decrease (successive shortest paths)', () => {
  const rand = rng(5);
  for (let trial = 0; trial < 40; trial++) {
    const n = 6;
    const { g } = build(n, randomNetwork(rand, n, 14, true));
    const steps = g.solve(0, n - 1).steps;
    for (let i = 1; i < steps.length; i++) {
      assert.ok(steps[i].pathCost >= steps[i - 1].pathCost, 'trial ' + trial + ' step ' + i);
    }
  }
});

test('random networks: max flow equals Edmonds-Karp, invariants hold, residual has no negative cycle', () => {
  const rand = rng(77);
  for (let trial = 0; trial < 120; trial++) {
    const n = 4 + Math.floor(rand() * 4);
    const edges = randomNetwork(rand, n, 6 + Math.floor(rand() * 12), true);
    const { g, ids } = build(n, edges);
    const res = g.solve(0, n - 1);
    assert.strictEqual(res.flow, edmondsKarp(n, edges, 0, n - 1), 'trial ' + trial + ' flow value');
    checkFlowInvariants(g, ids, edges, 0, n - 1);
    assert.strictEqual(hasNegativeResidualCycle(g), false, 'trial ' + trial + ' min-cost optimality certificate');
  }
});

test('negative-cost edges are handled', () => {
  // Cheapest S-T path uses the negative edge B -> C.
  const { g, ids } = build(4, [
    { u: 0, v: 1, cap: 1, cost: 4 }, { u: 1, v: 3, cap: 1, cost: 4 },
    { u: 0, v: 2, cap: 1, cost: 5 }, { u: 2, v: 1, cap: 1, cost: -4 }
  ]);
  const first = g.step(0, 3);
  assert.deepStrictEqual(first.nodes, [0, 2, 1, 3]);
  assert.strictEqual(first.pathCost, 5);
  assert.strictEqual(g.flowOn(ids[3]), 1);
});

test('no path from source to sink yields zero flow and a done solver', () => {
  const { g } = build(4, [{ u: 0, v: 1, cap: 3, cost: 1 }, { u: 2, v: 3, cap: 3, cost: 1 }]);
  assert.strictEqual(g.step(0, 3), null);
  assert.strictEqual(g.flow, 0);
  assert.strictEqual(g.totalCost, 0);
  assert.strictEqual(g.done, true);
  assert.deepStrictEqual(g.solve(0, 3), { flow: 0, cost: 0, steps: [] });
});

test('zero-capacity edges carry nothing', () => {
  const { g, ids } = build(3, [{ u: 0, v: 1, cap: 0, cost: 1 }, { u: 1, v: 2, cap: 5, cost: 1 }]);
  assert.strictEqual(g.solve(0, 2).flow, 0);
  assert.strictEqual(g.flowOn(ids[0]), 0);
  assert.strictEqual(g.flowOn(ids[1]), 0);
});

test('bottleneck is pushed in one step and parallel edges are used cheapest first', () => {
  const { g } = build(2, [{ u: 0, v: 1, cap: 3, cost: 7 }, { u: 0, v: 1, cap: 2, cost: 2 }]);
  const a = g.step(0, 1);
  assert.strictEqual(a.pathCost, 2);
  assert.strictEqual(a.bottleneck, 2);
  const b = g.step(0, 1);
  assert.strictEqual(b.pathCost, 7);
  assert.strictEqual(b.bottleneck, 3);
  assert.strictEqual(g.totalCost, 2 * 2 + 3 * 7);
  assert.strictEqual(g.flow, 5);
});

test('resetFlow restores the original capacities and can be re-solved identically', () => {
  const rand = rng(3);
  const edges = randomNetwork(rand, 6, 14, true);
  const { g } = build(6, edges);
  const first = g.solve(0, 5);
  g.resetFlow();
  assert.strictEqual(g.flow, 0);
  assert.strictEqual(g.done, false);
  const second = g.solve(0, 5);
  assert.deepStrictEqual({ f: second.flow, c: second.cost }, { f: first.flow, c: first.cost });
});

test('a negative cycle with spare capacity is reported, not looped forever', () => {
  const g = new MinCostMaxFlow(4);
  g.addEdge(0, 1, 1, 1);
  g.addEdge(1, 2, 1, -3);
  g.addEdge(2, 1, 1, 1);
  g.addEdge(2, 3, 1, 1);
  assert.throws(() => g.step(0, 3), /negative-cost cycle/);
});

test('input validation', () => {
  assert.throws(() => new MinCostMaxFlow(1), RangeError);
  const g = new MinCostMaxFlow(3);
  assert.throws(() => g.addEdge(0, 0, 1, 1), RangeError);
  assert.throws(() => g.addEdge(0, 5, 1, 1), RangeError);
  assert.throws(() => g.addEdge(0, 1, -1, 1), RangeError);
  assert.throws(() => g.addEdge(0, 1, 1.5, 1), RangeError);
  assert.throws(() => g.addEdge(0, 1, 1, 0.5), RangeError);
  assert.throws(() => buildAssignment([]), RangeError);
});

test('every shipped preset solves to a valid optimal flow', () => {
  for (const p of PRESETS) {
    const g = new MinCostMaxFlow(p.n);
    const ids = p.edges.map((e) => g.addEdge(e.u, e.v, e.cap, e.cost));
    g.solve(p.source, p.sink);
    assert.strictEqual(g.flow, edmondsKarp(p.n, p.edges, p.source, p.sink), p.name);
    checkFlowInvariants(g, ids, p.edges, p.source, p.sink);
    assert.strictEqual(hasNegativeResidualCycle(g), false, p.name);
    assert.strictEqual(p.pos.length, p.n);
    assert.strictEqual(p.names.length, p.n);
  }
});
