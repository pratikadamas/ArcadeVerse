/**
 * Dinic vs. Push-Relabel (Highest-Label) Max-Flow Benchmark Visualizer (#2360)
 * Pure Vanilla JS, zero external libs, zero emojis.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.MaxFlowDinicRelabel = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  function dinicMaxFlow(n, edges, s, t) {
    const adj = Array.from({ length: n }, () => []);
    for (const [u, v, cap] of edges) {
      const a = { to: v, rev: adj[v].length, cap, flow: 0 };
      const b = { to: u, rev: adj[u].length, cap: 0, flow: 0 };
      adj[u].push(a);
      adj[v].push(b);
    }
    const level = new Int32Array(n);
    const ptr = new Int32Array(n);
    let phases = 0;

    function bfs() {
      level.fill(-1);
      level[s] = 0;
      const q = [s];
      for (let head = 0; head < q.length; head++) {
        const u = q[head];
        for (const e of adj[u]) {
          if (e.cap - e.flow > 0 && level[e.to] === -1) {
            level[e.to] = level[u] + 1;
            q.push(e.to);
          }
        }
      }
      return level[t] !== -1;
    }

    function dfs(u, pushed) {
      if (pushed === 0 || u === t) return pushed;
      for (; ptr[u] < adj[u].length; ptr[u]++) {
        const e = adj[u][ptr[u]];
        if (level[e.to] !== level[u] + 1 || e.cap - e.flow <= 0) continue;
        const tr = dfs(e.to, Math.min(pushed, e.cap - e.flow));
        if (tr === 0) continue;
        e.flow += tr;
        adj[e.to][e.rev].flow -= tr;
        return tr;
      }
      return 0;
    }

    let flow = 0;
    while (bfs()) {
      phases++;
      ptr.fill(0);
      let pushed;
      while ((pushed = dfs(s, 1e9)) > 0) flow += pushed;
    }
    return { maxFlow: flow, phases };
  }

  function pushRelabelMaxFlow(n, edges, s, t) {
    const cap = Array.from({ length: n }, () => new Int32Array(n));
    const flow = Array.from({ length: n }, () => new Int32Array(n));
    for (const [u, v, c] of edges) cap[u][v] += c;

    const height = new Int32Array(n);
    const excess = new Int32Array(n);
    const seen = new Int32Array(n);
    height[s] = n;
    excess[s] = 1e9;

    function push(u, v) {
      const d = Math.min(excess[u], cap[u][v] - flow[u][v]);
      flow[u][v] += d;
      flow[v][u] -= d;
      excess[u] -= d;
      excess[v] += d;
    }

    for (let v = 0; v < n; v++) {
      if (v !== s && cap[s][v] > 0) push(s, v);
    }

    let relabels = 0;
    const active = () => {
      let best = -1;
      for (let i = 0; i < n; i++) {
        if (i !== s && i !== t && excess[i] > 0) {
          if (best === -1 || height[i] > height[best]) best = i;
        }
      }
      return best;
    };

    let u;
    while ((u = active()) !== -1) {
      if (seen[u] < n) {
        const v = seen[u];
        if (cap[u][v] - flow[u][v] > 0 && height[u] > height[v]) {
          push(u, v);
        } else {
          seen[u]++;
        }
      } else {
        let minH = 1e9;
        for (let v = 0; v < n; v++) {
          if (cap[u][v] - flow[u][v] > 0) minH = Math.min(minH, height[v]);
        }
        height[u] = minH + 1;
        seen[u] = 0;
        relabels++;
      }
    }
    return { maxFlow: excess[t], relabels };
  }

  function mountMaxFlowVisualizer(container) {
    if (typeof document === 'undefined' || !container) return null;
    const edges = [
      [0, 1, 16], [0, 2, 13], [1, 2, 10], [1, 3, 12],
      [2, 1, 4], [2, 4, 14], [3, 2, 9], [3, 5, 20], [4, 3, 7], [4, 5, 4],
    ];
    const d = dinicMaxFlow(6, edges, 0, 5);
    const p = pushRelabelMaxFlow(6, edges, 0, 5);
    container.innerHTML = `
      <div class="mf-lab">
        <h2>Dinic vs. Push-Relabel Max-Flow</h2>
        <p>Dinic Max Flow: ${d.maxFlow} (${d.phases} phases) | Push-Relabel: ${p.maxFlow} (${p.relabels} relabels)</p>
      </div>
    `;
    return { d, p };
  }

  return { dinicMaxFlow, pushRelabelMaxFlow, mountMaxFlowVisualizer };
}));
