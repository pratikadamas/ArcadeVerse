(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeBoruvkaParallelMst = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function makeDsu(n) {
    var parent = Array.from({ length: n }, function (_, i) { return i; });
    function find(x) {
      while (parent[x] !== x) {
        parent[x] = parent[parent[x]];
        x = parent[x];
      }
      return x;
    }
    function union(a, b) {
      var ra = find(a);
      var rb = find(b);
      if (ra === rb) return false;
      parent[rb] = ra;
      return true;
    }
    return { find: find, union: union };
  }

  function boruvkaMst(n, edges) {
    var dsu = makeDsu(n);
    var components = n;
    var totalWeight = 0;
    var rounds = 0;
    var mstEdges = [];

    while (components > 1 && rounds < n) {
      rounds += 1;
      var cheapest = new Array(n).fill(null);
      for (var i = 0; i < edges.length; i += 1) {
        var e = edges[i];
        var ru = dsu.find(e.u);
        var rv = dsu.find(e.v);
        if (ru === rv) continue;
        if (!cheapest[ru] || e.w < cheapest[ru].w) cheapest[ru] = e;
        if (!cheapest[rv] || e.w < cheapest[rv].w) cheapest[rv] = e;
      }
      var merged = false;
      for (var c = 0; c < n; c += 1) {
        var edge = cheapest[c];
        if (edge && dsu.union(edge.u, edge.v)) {
          totalWeight += edge.w;
          mstEdges.push(edge);
          components -= 1;
          merged = true;
        }
      }
      if (!merged) break;
    }
    return { totalWeight: totalWeight, rounds: rounds, edges: mstEdges };
  }

  function kruskalMst(n, edges) {
    var dsu = makeDsu(n);
    var sorted = edges.slice().sort(function (a, b) { return a.w - b.w; });
    var totalWeight = 0;
    sorted.forEach(function (e) {
      if (dsu.union(e.u, e.v)) totalWeight += e.w;
    });
    return { totalWeight: totalWeight };
  }

  function mountBoruvkaLab(container) {
    if (!container || typeof document === 'undefined') return null;
    container.innerHTML = '';
    var wrap = document.createElement('div');
    wrap.className = 'av-bpm-shell';
    var canvas = document.createElement('canvas');
    canvas.className = 'av-bpm-canvas';
    canvas.width = 640;
    canvas.height = 320;
    wrap.appendChild(canvas);
    container.appendChild(wrap);
    return { canvas: canvas };
  }

  return {
    boruvkaMst: boruvkaMst,
    kruskalMst: kruskalMst,
    mountBoruvkaLab: mountBoruvkaLab
  };
}));
