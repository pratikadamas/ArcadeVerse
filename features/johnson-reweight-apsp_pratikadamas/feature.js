(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeJohnsonReweightApsp = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function bellmanFordPotentials(numNodes, edges) {
    var h = new Float64Array(numNodes);
    for (var iter = 0; iter < numNodes - 1; iter++) {
      var changed = false;
      for (var i = 0; i < edges.length; i++) {
        var e = edges[i];
        if (h[e.u] + e.w < h[e.v]) {
          h[e.v] = h[e.u] + e.w;
          changed = true;
        }
      }
      if (!changed) break;
    }

    for (var j = 0; j < edges.length; j++) {
      var e2 = edges[j];
      if (h[e2.u] + e2.w < h[e2.v]) {
        return { ok: false, negativeCycle: true, h: null };
      }
    }
    return { ok: true, negativeCycle: false, h: Array.from(h) };
  }

  function reweightEdges(edges, h) {
    return edges.map(function (e) {
      return {
        u: e.u,
        v: e.v,
        w: e.w + h[e.u] - h[e.v],
        originalW: e.w
      };
    });
  }

  function dijkstra(numNodes, adj, src) {
    var dist = new Float64Array(numNodes);
    dist.fill(Infinity);
    dist[src] = 0;

    var heap = [{ node: src, d: 0 }];
    function push(item) {
      heap.push(item);
      var i = heap.length - 1;
      while (i > 0) {
        var p = (i - 1) >> 1;
        if (heap[p].d <= heap[i].d) break;
        var tmp = heap[p];
        heap[p] = heap[i];
        heap[i] = tmp;
        i = p;
      }
    }
    function pop() {
      var top = heap[0];
      var last = heap.pop();
      if (heap.length > 0) {
        heap[0] = last;
        var i = 0;
        while (true) {
          var l = 2 * i + 1;
          var r = 2 * i + 2;
          var s = i;
          if (l < heap.length && heap[l].d < heap[s].d) s = l;
          if (r < heap.length && heap[r].d < heap[s].d) s = r;
          if (s === i) break;
          var tmp = heap[i];
          heap[i] = heap[s];
          heap[s] = tmp;
          i = s;
        }
      }
      return top;
    }

    while (heap.length > 0) {
      var cur = pop();
      if (cur.d > dist[cur.node]) continue;
      var neighbors = adj[cur.node];
      for (var i = 0; i < neighbors.length; i++) {
        var edge = neighbors[i];
        var nd = cur.d + edge.w;
        if (nd < dist[edge.v]) {
          dist[edge.v] = nd;
          push({ node: edge.v, d: nd });
        }
      }
    }
    return dist;
  }

  function johnsonAPSP(numNodes, edges) {
    var bf = bellmanFordPotentials(numNodes, edges);
    if (!bf.ok) {
      return { ok: false, negativeCycle: true, dist: null, h: null, reweightedEdges: [] };
    }

    var rwEdges = reweightEdges(edges, bf.h);
    var adj = new Array(numNodes);
    for (var i = 0; i < numNodes; i++) adj[i] = [];
    for (var j = 0; j < rwEdges.length; j++) {
      adj[rwEdges[j].u].push(rwEdges[j]);
    }

    var dist = new Array(numNodes);
    for (var u = 0; u < numNodes; u++) {
      var dPrime = dijkstra(numNodes, adj, u);
      dist[u] = new Array(numNodes);
      for (var v = 0; v < numNodes; v++) {
        dist[u][v] = Number.isFinite(dPrime[v]) ? dPrime[v] - bf.h[u] + bf.h[v] : Infinity;
      }
    }

    return {
      ok: true,
      negativeCycle: false,
      dist: dist,
      h: bf.h,
      reweightedEdges: rwEdges
    };
  }

  function floydWarshall(numNodes, edges) {
    var dist = Array.from({ length: numNodes }, function (_, i) {
      return Array.from({ length: numNodes }, function (_, j) {
        return i === j ? 0 : Infinity;
      });
    });
    edges.forEach(function (e) {
      if (e.w < dist[e.u][e.v]) dist[e.u][e.v] = e.w;
    });
    for (var k = 0; k < numNodes; k++) {
      for (var i = 0; i < numNodes; i++) {
        for (var j = 0; j < numNodes; j++) {
          if (dist[i][k] + dist[k][j] < dist[i][j]) {
            dist[i][j] = dist[i][k] + dist[k][j];
          }
        }
      }
    }
    return dist;
  }

  var modalEl = null;

  function drawGraph(canvas, numNodes, edges, h, showReweighted) {
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    var w = canvas.width;
    var hgt = canvas.height;
    ctx.fillStyle = '#090e1a';
    ctx.fillRect(0, 0, w, hgt);

    var pos = [];
    for (var i = 0; i < numNodes; i++) {
      var ang = (i / numNodes) * Math.PI * 2 - Math.PI * 0.5;
      pos.push({
        x: w * 0.5 + Math.cos(ang) * 140,
        y: hgt * 0.5 + Math.sin(ang) * 85
      });
    }

    ctx.font = '12px system-ui, sans-serif';
    edges.forEach(function (e) {
      var p1 = pos[e.u];
      var p2 = pos[e.v];
      var weight = showReweighted ? e.w : e.originalW;
      ctx.strokeStyle = weight < 0 ? '#ef4444' : '#38bdf8';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();

      var mx = (p1.x + p2.x) * 0.5;
      var my = (p1.y + p2.y) * 0.5;
      ctx.fillStyle = weight < 0 ? '#fca5a5' : '#bae6fd';
      ctx.fillText(String(weight), mx + 4, my - 4);
    });

    for (var v = 0; v < numNodes; v++) {
      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(pos[v].x, pos[v].y, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f8fafc';
      ctx.fillText('v' + v + ' (h=' + h[v] + ')', pos[v].x - 24, pos[v].y + 4);
    }
  }

  function openModal() {
    if (typeof document === 'undefined') return;
    if (modalEl) {
      modalEl.classList.add('is-open');
      return;
    }

    modalEl = document.createElement('div');
    modalEl.className = 'jra-modal is-open';
    modalEl.innerHTML =
      '<div class="jra-dialog" role="dialog" aria-modal="true" aria-label="Johnson APSP Reweighting Lab">' +
      '  <div class="jra-header">' +
      '    <h2>Johnson APSP Bellman-Ford Reweighting &amp; Dijkstra Lab</h2>' +
      '    <button type="button" class="jra-close" aria-label="Close">Close</button>' +
      '  </div>' +
      '  <div class="jra-controls">' +
      '    <label><input type="checkbox" id="jra-rw" checked> Show Reweighted Edges (w\' &ge; 0)</label>' +
      '  </div>' +
      '  <canvas id="jra-canvas" width="560" height="260"></canvas>' +
      '</div>';

    document.body.appendChild(modalEl);

    var canvas = modalEl.querySelector('#jra-canvas');
    var rwEl = modalEl.querySelector('#jra-rw');
    var edges = [
      { u: 0, v: 1, w: 3 },
      { u: 1, v: 2, w: -4 },
      { u: 2, v: 3, w: 2 },
      { u: 3, v: 0, w: 1 },
      { u: 0, v: 2, w: 5 }
    ];
    var res = johnsonAPSP(4, edges);

    function update() {
      drawGraph(canvas, 4, res.reweightedEdges, res.h, rwEl.checked);
    }

    rwEl.addEventListener('change', update);
    modalEl.querySelector('.jra-close').addEventListener('click', closeModal);
    update();
  }

  function closeModal() {
    if (modalEl) modalEl.classList.remove('is-open');
  }

  return {
    bellmanFordPotentials: bellmanFordPotentials,
    reweightEdges: reweightEdges,
    johnsonAPSP: johnsonAPSP,
    floydWarshall: floydWarshall,
    openModal: openModal,
    closeModal: closeModal
  };
});
