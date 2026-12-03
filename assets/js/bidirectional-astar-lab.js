/**
 * bidirectional-astar-lab.js
 * Binary-heap priority queue, Dijkstra, A* (Manhattan/Octile/Euclidean),
 * and Bidirectional A* on weighted terrain grids (Road=1, Swamp=5, Wall=Infinity).
 * Pure Vanilla JS / 2D Canvas / CSS3 — zero external dependencies, zero emojis.
 */

'use strict';

class MinHeap {
  constructor() { this.data = []; }
  get size() { return this.data.length; }
  push(item) {
    this.data.push(item);
    let i = this.data.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.data[p].f <= this.data[i].f) break;
      [this.data[p], this.data[i]] = [this.data[i], this.data[p]];
      i = p;
    }
  }
  pop() {
    if (this.data.length === 0) return null;
    const top = this.data[0];
    const last = this.data.pop();
    if (this.data.length > 0) {
      this.data[0] = last;
      let i = 0;
      const n = this.data.length;
      while (true) {
        let best = i;
        const l = 2 * i + 1, r = 2 * i + 2;
        if (l < n && this.data[l].f < this.data[best].f) best = l;
        if (r < n && this.data[r].f < this.data[best].f) best = r;
        if (best === i) break;
        [this.data[i], this.data[best]] = [this.data[best], this.data[i]];
        i = best;
      }
    }
    return top;
  }
}

function heuristic(a, b, mode = 'manhattan') {
  const dx = Math.abs(a.x - b.x);
  const dy = Math.abs(a.y - b.y);
  if (mode === 'euclidean') return Math.hypot(dx, dy);
  if (mode === 'octile') return Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy);
  return dx + dy;
}

class WeightedGridPathfinder {
  constructor(cols = 20, rows = 15, weights = null) {
    this.cols = cols;
    this.rows = rows;
    this.weights = weights || Array.from({ length: rows }, () => Array(cols).fill(1));
  }

  _neighbors(x, y) {
    const out = [];
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (const [dx, dy] of dirs) {
      const nx = x + dx, ny = y + dy;
      if (nx >= 0 && nx < this.cols && ny >= 0 && ny < this.rows && this.weights[ny][nx] < Infinity) {
        out.push({ x: nx, y: ny, cost: this.weights[ny][nx] });
      }
    }
    return out;
  }

  solveUnidirectional(start, goal, useHeuristic = true, hMode = 'manhattan') {
    const pq = new MinHeap();
    const gScore = new Map();
    const key = (p) => `${p.x},${p.y}`;
    gScore.set(key(start), 0);
    pq.push({ x: start.x, y: start.y, f: useHeuristic ? heuristic(start, goal, hMode) : 0 });
    let expanded = 0;

    while (pq.size > 0) {
      const cur = pq.pop();
      const ck = key(cur);
      if (cur.x === goal.x && cur.y === goal.y) {
        return { cost: gScore.get(ck), expanded };
      }
      expanded++;
      const cg = gScore.get(ck);
      for (const nb of this._neighbors(cur.x, cur.y)) {
        const nk = key(nb);
        const ng = cg + nb.cost;
        if (ng < (gScore.get(nk) ?? Infinity)) {
          gScore.set(nk, ng);
          const h = useHeuristic ? heuristic(nb, goal, hMode) : 0;
          pq.push({ x: nb.x, y: nb.y, f: ng + h });
        }
      }
    }
    return { cost: Infinity, expanded };
  }

  solveBidirectionalAStar(start, goal, hMode = 'manhattan') {
    const key = (p) => `${p.x},${p.y}`;
    const pqF = new MinHeap(), pqB = new MinHeap();
    const gF = new Map([[key(start), 0]]), gB = new Map([[key(goal), 0]]);
    pqF.push({ x: start.x, y: start.y, f: heuristic(start, goal, hMode) });
    pqB.push({ x: goal.x, y: goal.y, f: heuristic(goal, start, hMode) });

    let bestCost = Infinity;
    let expanded = 0;

    while (pqF.size > 0 && pqB.size > 0) {
      if (pqF.data[0].f >= bestCost && pqB.data[0].f >= bestCost) break;

      const step = (pq, gOwn, gOther, target) => {
        const cur = pq.pop();
        if (!cur) return;
        const ck = key(cur);
        expanded++;
        const cg = gOwn.get(ck);
        if (gOther.has(ck)) bestCost = Math.min(bestCost, cg + gOther.get(ck));
        for (const nb of this._neighbors(cur.x, cur.y)) {
          const nk = key(nb);
          const ng = cg + nb.cost;
          if (ng < (gOwn.get(nk) ?? Infinity)) {
            gOwn.set(nk, ng);
            if (gOther.has(nk)) bestCost = Math.min(bestCost, ng + gOther.get(nk));
            pq.push({ x: nb.x, y: nb.y, f: ng + heuristic(nb, target, hMode) });
          }
        }
      };

      if (pqF.data[0].f <= pqB.data[0].f) step(pqF, gF, gB, goal);
      else step(pqB, gB, gF, start);
    }
    return { cost: bestCost, expanded };
  }
}

class BidirectionalAStarLab {
  constructor(containerId = 'bidirectional-astar-lab') {
    if (typeof document === 'undefined') return;
    this._container = document.getElementById(containerId);
    if (!this._container) return;
    this._pf = new WeightedGridPathfinder(20, 14);
    this._canvas = document.createElement('canvas');
    this._canvas.width = 640; this._canvas.height = 448;
    this._container.appendChild(this._canvas);
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { MinHeap, heuristic, WeightedGridPathfinder, BidirectionalAStarLab };
}
if (typeof window !== 'undefined') {
  window.WeightedGridPathfinder = WeightedGridPathfinder;
  window.BidirectionalAStarLab = BidirectionalAStarLab;
}
