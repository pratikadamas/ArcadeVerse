/**
 * Edmonds' Blossom Maximum-Matching & Augmenting-Path Graph Visualizer
 * Pure Vanilla JS + 2D Canvas general-graph maximum cardinality matching solver.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.EdmondsBlossomLab = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function maxMatchingBlossom(n, edges) {
    const adj = Array.from({ length: n }, function () { return []; });
    for (let i = 0; i < edges.length; i++) {
      const u = edges[i][0];
      const v = edges[i][1];
      if (u !== v) {
        adj[u].push(v);
        adj[v].push(u);
      }
    }

    const match = new Int32Array(n).fill(-1);
    const p = new Int32Array(n).fill(-1);
    const base = new Int32Array(n);
    const used = new Uint8Array(n);
    const blossom = new Uint8Array(n);
    const q = [];

    function lca(a, b) {
      const usedPath = new Uint8Array(n);
      while (true) {
        a = base[a];
        usedPath[a] = 1;
        if (match[a] === -1) break;
        a = p[match[a]];
      }
      while (true) {
        b = base[b];
        if (usedPath[b]) return b;
        b = p[match[b]];
      }
    }

    function markPath(v, b, children) {
      while (base[v] !== b) {
        blossom[base[v]] = blossom[base[match[v]]] = 1;
        p[v] = children;
        children = match[v];
        v = p[match[v]];
      }
    }

    function findPath(rootNode) {
      used.fill(0);
      p.fill(-1);
      for (let i = 0; i < n; i++) base[i] = i;
      used[rootNode] = 1;
      q.length = 0;
      q.push(rootNode);

      let head = 0;
      while (head < q.length) {
        const v = q[head++];
        const neighbors = adj[v];
        for (let i = 0; i < neighbors.length; i++) {
          const to = neighbors[i];
          if (base[v] === base[to] || match[v] === to) continue;
          if (to === rootNode || (match[to] !== -1 && p[match[to]] !== -1)) {
            const curbase = lca(v, to);
            blossom.fill(0);
            markPath(v, curbase, to);
            markPath(to, curbase, v);
            for (let j = 0; j < n; j++) {
              if (blossom[base[j]]) {
                base[j] = curbase;
                if (!used[j]) {
                  used[j] = 1;
                  q.push(j);
                }
              }
            }
          } else if (p[to] === -1) {
            p[to] = v;
            if (match[to] === -1) return to;
            const nxt = match[to];
            used[nxt] = 1;
            q.push(nxt);
          }
        }
      }
      return -1;
    }

    for (let i = 0; i < n; i++) {
      if (match[i] === -1) {
        let v = findPath(i);
        while (v !== -1) {
          const pv = p[v];
          const ppv = match[pv];
          match[v] = pv;
          match[pv] = v;
          v = ppv;
        }
      }
    }

    let size = 0;
    const pairs = [];
    for (let i = 0; i < n; i++) {
      if (match[i] > i) {
        size++;
        pairs.push([i, match[i]]);
      }
    }
    return { size: size, pairs: pairs, match: Array.from(match) };
  }

  function initUI(container) {
    if (typeof document === 'undefined' || !container) return null;
    container.innerHTML = '';

    const root = document.createElement('div');
    root.className = 'blossom-lab-shell';

    const header = document.createElement('div');
    header.className = 'blossom-lab-header';
    header.innerHTML = '<h2>Edmonds\' Blossom Matching Lab</h2><p>General-Graph Maximum Matching &amp; Odd-Cycle Contraction</p>';

    const canvas = document.createElement('canvas');
    canvas.width = 360;
    canvas.height = 300;
    canvas.className = 'blossom-lab-canvas';

    root.appendChild(header);
    root.appendChild(canvas);
    container.appendChild(root);

    const n = 5;
    const edges = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 0]];
    const res = maxMatchingBlossom(n, edges);

    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#0d1117';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const cx = 180, cy = 150, r = 95;
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 - Math.PI / 2;
      pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
    }

    ctx.strokeStyle = '#303b4e';
    ctx.lineWidth = 2;
    for (let i = 0; i < edges.length; i++) {
      ctx.beginPath();
      ctx.moveTo(pts[edges[i][0]].x, pts[edges[i][0]].y);
      ctx.lineTo(pts[edges[i][1]].x, pts[edges[i][1]].y);
      ctx.stroke();
    }

    ctx.strokeStyle = '#7ee787';
    ctx.lineWidth = 4;
    for (let i = 0; i < res.pairs.length; i++) {
      ctx.beginPath();
      ctx.moveTo(pts[res.pairs[i][0]].x, pts[res.pairs[i][0]].y);
      ctx.lineTo(pts[res.pairs[i][1]].x, pts[res.pairs[i][1]].y);
      ctx.stroke();
    }

    ctx.fillStyle = '#58a6ff';
    for (let i = 0; i < n; i++) {
      ctx.beginPath();
      ctx.arc(pts[i].x, pts[i].y, 10, 0, Math.PI * 2);
      ctx.fill();
    }
    return { render: function () {} };
  }

  return {
    maxMatchingBlossom: maxMatchingBlossom,
    initUI: initUI
  };
}));
