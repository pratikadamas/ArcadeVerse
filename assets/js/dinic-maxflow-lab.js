/**
 * dinic-maxflow-lab.js
 * Dinic's BFS level-graph + DFS blocking-flow Max-Flow / Min-Cut solver.
 * Pure Vanilla JS / Canvas / CSS3 — zero external dependencies, zero emojis.
 */

'use strict';

class DinicSolver {
  constructor(n) {
    this.n = n;
    this.adj = Array.from({ length: n }, () => []);
    this.level = new Int32Array(n);
    this.ptr = new Int32Array(n);
    this.originalEdges = [];
  }

  addEdge(u, v, cap) {
    const a = { to: v, rev: this.adj[v].length, cap, flow: 0, isForward: true };
    const b = { to: u, rev: this.adj[u].length, cap: 0, flow: 0, isForward: false };
    this.adj[u].push(a);
    this.adj[v].push(b);
    this.originalEdges.push({ u, v, cap, edgeRef: a });
  }

  _bfs(s, t) {
    this.level.fill(-1);
    this.level[s] = 0;
    const q = [s];
    for (let head = 0; head < q.length; head++) {
      const u = q[head];
      for (const e of this.adj[u]) {
        if (e.cap - e.flow > 0 && this.level[e.to] === -1) {
          this.level[e.to] = this.level[u] + 1;
          q.push(e.to);
        }
      }
    }
    return this.level[t] !== -1;
  }

  _dfs(u, t, pushed) {
    if (pushed === 0 || u === t) return pushed;
    for (; this.ptr[u] < this.adj[u].length; this.ptr[u]++) {
      const e = this.adj[u][this.ptr[u]];
      if (this.level[e.to] !== this.level[u] + 1 || e.cap - e.flow <= 0) continue;
      const tr = this._dfs(e.to, t, Math.min(pushed, e.cap - e.flow));
      if (tr > 0) {
        e.flow += tr;
        this.adj[e.to][e.rev].flow -= tr;
        return tr;
      }
    }
    return 0;
  }

  maxFlow(s, t) {
    let flow = 0;
    while (this._bfs(s, t)) {
      this.ptr.fill(0);
      while (true) {
        const pushed = this._dfs(s, t, Infinity);
        if (pushed === 0) break;
        flow += pushed;
      }
    }
    return flow;
  }

  minCut(s) {
    const visited = new Uint8Array(this.n);
    const q = [s];
    visited[s] = 1;
    for (let head = 0; head < q.length; head++) {
      const u = q[head];
      for (const e of this.adj[u]) {
        if (e.cap - e.flow > 0 && !visited[e.to]) {
          visited[e.to] = 1;
          q.push(e.to);
        }
      }
    }
    const cutEdges = [];
    for (const oe of this.originalEdges) {
      if (visited[oe.u] && !visited[oe.v]) cutEdges.push(oe);
    }
    return { reachable: visited, cutEdges };
  }
}

class DinicMaxFlowLab {
  constructor(containerId = 'dinic-maxflow-lab') {
    if (typeof document === 'undefined') return;
    this._container = document.getElementById(containerId);
    if (!this._container) return;
    this._canvas = document.createElement('canvas');
    this._canvas.width = 720; this._canvas.height = 360;
    this._container.appendChild(this._canvas);
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { DinicSolver, DinicMaxFlowLab };
}
if (typeof window !== 'undefined') {
  window.DinicSolver = DinicSolver;
  window.DinicMaxFlowLab = DinicMaxFlowLab;
}
