(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeCentroidDecompLab = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  function buildCentroidDecomposition(n, edges) {
    var adj = [];
    for (var i = 0; i < n; i++) adj.push([]);
    for (var e = 0; e < edges.length; e++) {
      var u = edges[e][0];
      var v = edges[e][1];
      adj[u].push(v);
      adj[v].push(u);
    }

    var removed = new Uint8Array(n);
    var subSize = new Int32Array(n);
    var parent = new Int32Array(n).fill(-1);
    var depth = new Int32Array(n);
    var order = [];
    var distToAncestor = [];
    for (var k = 0; k < n; k++) distToAncestor.push({});

    function calcSize(u, p) {
      subSize[u] = 1;
      for (var i = 0; i < adj[u].length; i++) {
        var v = adj[u][i];
        if (v !== p && !removed[v]) {
          subSize[u] += calcSize(v, u);
        }
      }
      return subSize[u];
    }

    function findCentroid(u, p, total) {
      for (var i = 0; i < adj[u].length; i++) {
        var v = adj[u][i];
        if (v !== p && !removed[v] && subSize[v] > total / 2) {
          return findCentroid(v, u, total);
        }
      }
      return u;
    }

    function recordDistances(u, p, d, centroid) {
      distToAncestor[u][centroid] = d;
      for (var i = 0; i < adj[u].length; i++) {
        var v = adj[u][i];
        if (v !== p && !removed[v]) {
          recordDistances(v, u, d + 1, centroid);
        }
      }
    }

    var maxDepth = 0;

    function decompose(u, p, d) {
      var total = calcSize(u, -1);
      var c = findCentroid(u, -1, total);
      removed[c] = 1;
      parent[c] = p;
      depth[c] = d;
      if (d + 1 > maxDepth) maxDepth = d + 1;
      order.push(c);
      recordDistances(c, -1, 0, c);

      for (var i = 0; i < adj[c].length; i++) {
        var v = adj[c][i];
        if (!removed[v]) {
          decompose(v, c, d + 1);
        }
      }
    }

    if (n > 0) decompose(0, -1, 0);

    var minDist = new Float64Array(n).fill(Infinity);
    return {
      n: n,
      adj: adj,
      parent: parent,
      depth: depth,
      maxDepth: maxDepth,
      order: order,
      distToAncestor: distToAncestor,
      minDist: minDist
    };
  }

  function markNode(cd, u) {
    var cur = u;
    while (cur !== -1) {
      var d = cd.distToAncestor[u][cur];
      if (d < cd.minDist[cur]) {
        cd.minDist[cur] = d;
      }
      cur = cd.parent[cur];
    }
  }

  function queryNearestMarked(cd, u) {
    var best = Infinity;
    var cur = u;
    while (cur !== -1) {
      var d = cd.distToAncestor[u][cur] + cd.minDist[cur];
      if (d < best) best = d;
      cur = cd.parent[cur];
    }
    return best;
  }

  // --- Browser UI ---
  var state = {
    modalEl: null,
    cd: null,
    edges: [],
    step: 0
  };

  var COLORS = ["#ef4444", "#f59e0b", "#22c55e", "#38bdf8", "#a855f7"];

  function createSampleTree() {
    var edges = [
      [0, 1], [0, 2], [1, 3], [1, 4], [2, 5], [2, 6],
      [3, 7], [4, 8], [5, 9], [6, 10], [7, 11]
    ];
    state.edges = edges;
    state.cd = buildCentroidDecomposition(12, edges);
    state.step = state.cd.order.length;
  }

  function renderDualView() {
    if (typeof document === "undefined" || !state.cd) return;
    var canvas = document.getElementById("cdl-canvas");
    if (!canvas) return;
    var ctx = canvas.getContext("2d");
    var w = canvas.width;
    var h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Divider
    ctx.strokeStyle = "#1e293b";
    ctx.beginPath();
    ctx.moveTo(w / 2, 0);
    ctx.lineTo(w / 2, h);
    ctx.stroke();

    var n = state.cd.n;
    var posL = [];
    for (var i = 0; i < n; i++) {
      var ang = (2 * Math.PI * i) / n - Math.PI / 2;
      posL.push([w * 0.25 + Math.cos(ang) * 95, h * 0.54 + Math.sin(ang) * 95]);
    }

    ctx.strokeStyle = "#475569";
    ctx.lineWidth = 1.5;
    for (var e = 0; e < state.edges.length; e++) {
      var a = state.edges[e][0];
      var b = state.edges[e][1];
      ctx.beginPath();
      ctx.moveTo(posL[a][0], posL[a][1]);
      ctx.lineTo(posL[b][0], posL[b][1]);
      ctx.stroke();
    }

    var activeSet = {};
    for (var s = 0; s < state.step; s++) {
      activeSet[state.cd.order[s]] = true;
    }

    for (var v = 0; v < n; v++) {
      var col = activeSet[v] ? COLORS[state.cd.depth[v] % COLORS.length] : "#334155";
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(posL[v][0], posL[v][1], 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.font = "10px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(v), posL[v][0], posL[v][1]);
    }

    // Right: Centroid Tree by depth
    var byDepth = {};
    for (var d = 0; d < state.cd.maxDepth; d++) byDepth[d] = [];
    for (var u = 0; u < n; u++) {
      if (activeSet[u]) byDepth[state.cd.depth[u]].push(u);
    }
    var posR = [];
    for (var dep = 0; dep < state.cd.maxDepth; dep++) {
      var list = byDepth[dep];
      for (var idx = 0; idx < list.length; idx++) {
        var node = list[idx];
        var rx = w * 0.54 + ((idx + 0.5) / Math.max(1, list.length)) * (w * 0.42);
        var ry = 55 + dep * 52;
        posR[node] = [rx, ry];
      }
    }

    ctx.strokeStyle = "#38bdf8";
    for (var c = 0; c < n; c++) {
      var p = state.cd.parent[c];
      if (p !== -1 && posR[c] && posR[p]) {
        ctx.beginPath();
        ctx.moveTo(posR[c][0], posR[c][1]);
        ctx.lineTo(posR[p][0], posR[p][1]);
        ctx.stroke();
      }
    }
    for (var r = 0; r < n; r++) {
      if (!posR[r]) continue;
      ctx.fillStyle = COLORS[state.cd.depth[r] % COLORS.length];
      ctx.beginPath();
      ctx.arc(posR[r][0], posR[r][1], 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.fillText(String(r), posR[r][0], posR[r][1]);
    }

    ctx.fillStyle = "#94a3b8";
    ctx.font = "12px sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("Original Tree", 16, 22);
    ctx.fillText("Centroid Tree (Depth <= " + state.cd.maxDepth + ")", w * 0.5 + 16, 22);
  }

  function openModal() {
    if (typeof document === "undefined" || state.modalEl) return;
    createSampleTree();

    var modal = document.createElement("div");
    modal.className = "cdl-modal";
    modal.innerHTML =
      '<div class="cdl-panel">' +
      '  <div class="cdl-header">' +
      '    <h2 class="cdl-title">Centroid Decomposition Visualizer</h2>' +
      '    <button class="cdl-close-btn" id="cdl-close-btn" aria-label="Close">x</button>' +
      "  </div>" +
      '  <div class="cdl-body">' +
      '    <canvas id="cdl-canvas" width="560" height="300"></canvas>' +
      '    <div class="cdl-controls">' +
      '      <div class="cdl-group">' +
      '        <div class="cdl-row"><span>Decomp Step</span><span class="cdl-val" id="cdl-step-val">12</span></div>' +
      '        <input class="cdl-slider" id="cdl-step" type="range" min="1" max="12" value="12">' +
      "      </div>" +
      "    </div>" +
      "  </div>" +
      '  <div class="cdl-stats"><span>Height: ' +
      state.cd.maxDepth +
      "</span><span>O(log N) Divide & Conquer</span></div>" +
      "</div>";

    document.body.appendChild(modal);
    state.modalEl = modal;

    document.getElementById("cdl-step").addEventListener("input", function (e) {
      state.step = parseInt(e.target.value, 10);
      document.getElementById("cdl-step-val").textContent = String(state.step);
      renderDualView();
    });
    document.getElementById("cdl-close-btn").addEventListener("click", closeModal);
    renderDualView();
  }

  function closeModal() {
    if (state.modalEl && state.modalEl.parentNode) {
      state.modalEl.parentNode.removeChild(state.modalEl);
    }
    state.modalEl = null;
  }

  return {
    buildCentroidDecomposition: buildCentroidDecomposition,
    markNode: markNode,
    queryNearestMarked: queryNearestMarked,
    openModal: openModal,
    closeModal: closeModal
  };
});
