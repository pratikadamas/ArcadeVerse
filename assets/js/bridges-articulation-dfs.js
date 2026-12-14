(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.BridgesArticulationDfs = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function analyzeGraph(n, edges) {
    const adj = Array.from({ length: n }, () => []);
    edges.forEach(([u, v], idx) => {
      adj[u].push({ to: v, idx });
      adj[v].push({ to: u, idx });
    });

    const tin = new Int32Array(n).fill(-1);
    const low = new Int32Array(n).fill(-1);
    const bridges = [];
    const artPoints = new Set();
    let timer = 0;

    function dfs(u, parentEdge) {
      tin[u] = low[u] = timer++;
      let children = 0;
      for (const { to, idx } of adj[u]) {
        if (idx === parentEdge) continue;
        if (tin[to] !== -1) {
          low[u] = Math.min(low[u], tin[to]);
        } else {
          children++;
          dfs(to, idx);
          low[u] = Math.min(low[u], low[to]);
          if (low[to] > tin[u]) bridges.push(idx);
          if (parentEdge !== -1 && low[to] >= tin[u]) artPoints.add(u);
        }
      }
      if (parentEdge === -1 && children > 1) artPoints.add(u);
    }

    for (let i = 0; i < n; i++) {
      if (tin[i] === -1) dfs(i, -1);
    }
    return { bridges, articulationPoints: Array.from(artPoints).sort((a, b) => a - b) };
  }

  function countComponents(n, edges, skipEdgeIdx = -1) {
    const adj = Array.from({ length: n }, () => []);
    edges.forEach(([u, v], idx) => {
      if (idx === skipEdgeIdx) return;
      adj[u].push(v);
      adj[v].push(u);
    });
    const vis = new Uint8Array(n);
    let comps = 0;
    for (let i = 0; i < n; i++) {
      if (vis[i]) continue;
      comps++;
      const q = [i];
      vis[i] = 1;
      while (q.length) {
        const u = q.pop();
        for (const v of adj[u]) {
          if (!vis[v]) { vis[v] = 1; q.push(v); }
        }
      }
    }
    return comps;
  }

  var _modal = null;
  function renderBridges(canvas) {
    if (!canvas || !canvas.getContext) return;
    var ctx = canvas.getContext('2d');
    var w = canvas.width, h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    var edges = [[0, 1], [1, 2], [2, 0], [1, 3], [3, 4]];
    var res = analyzeGraph(5, edges);
    var pts = [[120, 90], [240, 140], [120, 190], [380, 140], [520, 140]];
    edges.forEach(function (e, idx) {
      var isBridge = res.bridges.indexOf(idx) !== -1;
      ctx.strokeStyle = isBridge ? '#ef4444' : '#38bdf8';
      ctx.lineWidth = isBridge ? 4 : 2;
      ctx.beginPath();
      ctx.moveTo(pts[e[0]][0], pts[e[0]][1]);
      ctx.lineTo(pts[e[1]][0], pts[e[1]][1]);
      ctx.stroke();
    });
    pts.forEach(function (p, i) {
      var isArt = res.articulationPoints.indexOf(i) !== -1;
      ctx.fillStyle = isArt ? '#f59e0b' : '#e2e8f0';
      ctx.beginPath();
      ctx.arc(p[0], p[1], 12, 0, Math.PI * 2);
      ctx.fill();
    });
  }
  function closeModal() {
    if (_modal && _modal.parentNode) _modal.parentNode.removeChild(_modal);
    _modal = null;
  }
  function openModal() {
    if (typeof document === 'undefined' || _modal) return;
    _modal = document.createElement('div');
    _modal.className = 'av-bridges-lab-modal';
    _modal.innerHTML = '<div class="av-bridges-lab"><div class="av-bridges-lab-head"><h2 class="av-bridges-lab-title">Tarjan Bridges &amp; Articulation Points Lab</h2><button class="av-bridges-lab-close" aria-label="Close">x</button></div><div class="av-bridges-lab-body"><canvas class="av-bridges-lab-canvas" width="660" height="260"></canvas></div><div class="av-bridges-lab-stats"><span>Red: Cut-Edge Bridges</span><span>Amber: Articulation Vertices</span></div></div>';
    document.body.appendChild(_modal);
    _modal.querySelector('.av-bridges-lab-close').addEventListener('click', closeModal);
    renderBridges(_modal.querySelector('canvas'));
  }

  return { analyzeGraph, countComponents, openModal, closeModal };
}));
