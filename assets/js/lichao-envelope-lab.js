(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeLiChaoEnvelopeLab = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  function evalLine(line, x) {
    return line.m * x + line.b;
  }

  function createNode(m, b) {
    return {
      line: { m: m, b: b },
      left: null,
      right: null
    };
  }

  function createLiChaoTree(xMin, xMax) {
    return {
      xMin: typeof xMin === "number" ? xMin : -100,
      xMax: typeof xMax === "number" ? xMax : 100,
      root: null,
      lines: []
    };
  }

  function insertNode(node, l, r, newLine) {
    if (!node) {
      return createNode(newLine.m, newLine.b);
    }
    var mid = Math.floor((l + r) / 2);
    var leftBetter = evalLine(newLine, l) < evalLine(node.line, l);
    var midBetter = evalLine(newLine, mid) < evalLine(node.line, mid);

    if (midBetter) {
      var tmp = node.line;
      node.line = newLine;
      newLine = tmp;
    }

    if (l === r) {
      return node;
    }

    if (leftBetter !== midBetter) {
      node.left = insertNode(node.left, l, mid, newLine);
    } else {
      node.right = insertNode(node.right, mid + 1, r, newLine);
    }
    return node;
  }

  function addLine(tree, m, b) {
    var line = { m: m, b: b };
    tree.lines.push(line);
    tree.root = insertNode(tree.root, tree.xMin, tree.xMax, line);
  }

  function queryNode(node, l, r, x) {
    if (!node) return Infinity;
    var res = evalLine(node.line, x);
    if (l === r) return res;
    var mid = Math.floor((l + r) / 2);
    if (x <= mid) {
      return Math.min(res, queryNode(node.left, l, mid, x));
    }
    return Math.min(res, queryNode(node.right, mid + 1, r, x));
  }

  function query(tree, x) {
    if (!tree || !tree.root) return Infinity;
    var cx = Math.max(tree.xMin, Math.min(tree.xMax, Math.round(x)));
    return queryNode(tree.root, tree.xMin, tree.xMax, cx);
  }

  // --- Browser UI ---
  var state = {
    modalEl: null,
    tree: null,
    slope: -0.5,
    intercept: 4,
    queryX: 2
  };

  function renderPlot() {
    if (typeof document === "undefined" || !state.tree) return;
    var canvas = document.getElementById("lcl-canvas");
    if (!canvas) return;
    var ctx = canvas.getContext("2d");
    var w = canvas.width;
    var h = canvas.height;
    var xMin = -10;
    var xMax = 10;
    var yMin = -12;
    var yMax = 12;

    function toPx(x, y) {
      var px = ((x - xMin) / (xMax - xMin)) * w;
      var py = h - ((y - yMin) / (yMax - yMin)) * h;
      return [px, py];
    }

    ctx.clearRect(0, 0, w, h);

    // Axes
    ctx.strokeStyle = "#1e293b";
    ctx.lineWidth = 1;
    var o = toPx(0, 0);
    ctx.beginPath();
    ctx.moveTo(0, o[1]);
    ctx.lineTo(w, o[1]);
    ctx.moveTo(o[0], 0);
    ctx.lineTo(o[0], h);
    ctx.stroke();

    // All lines
    ctx.strokeStyle = "rgba(148, 163, 184, 0.35)";
    ctx.lineWidth = 1;
    for (var i = 0; i < state.tree.lines.length; i++) {
      var ln = state.tree.lines[i];
      var p0 = toPx(xMin, ln.m * xMin + ln.b);
      var p1 = toPx(xMax, ln.m * xMax + ln.b);
      ctx.beginPath();
      ctx.moveTo(p0[0], p0[1]);
      ctx.lineTo(p1[0], p1[1]);
      ctx.stroke();
    }

    // Lower envelope
    if (state.tree.lines.length > 0) {
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (var x = xMin; x <= xMax; x += 1) {
        var y = query(state.tree, x);
        var pt = toPx(x, y);
        if (x === xMin) ctx.moveTo(pt[0], pt[1]);
        else ctx.lineTo(pt[0], pt[1]);
      }
      ctx.stroke();
    }

    // Query marker
    var qy = query(state.tree, state.queryX);
    if (isFinite(qy)) {
      var qp = toPx(state.queryX, qy);
      ctx.fillStyle = "#f59e0b";
      ctx.beginPath();
      ctx.arc(qp[0], qp[1], 6, 0, Math.PI * 2);
      ctx.fill();
    }

    var statsEl = document.getElementById("lcl-stats-text");
    if (statsEl) {
      statsEl.textContent =
        "Lines: " +
        state.tree.lines.length +
        " | min(" +
        state.queryX +
        ") = " +
        (isFinite(qy) ? qy.toFixed(2) : "INF");
    }
  }

  function openModal() {
    if (typeof document === "undefined" || state.modalEl) return;
    state.tree = createLiChaoTree(-10, 10);
    addLine(state.tree, 0.8, 2);
    addLine(state.tree, -0.7, 3);
    addLine(state.tree, 0.1, -1);

    var modal = document.createElement("div");
    modal.className = "lcl-modal";
    modal.innerHTML =
      '<div class="lcl-panel">' +
      '  <div class="lcl-header">' +
      '    <h2 class="lcl-title">Li Chao Tree DP Envelope Optimizer</h2>' +
      '    <button class="lcl-close-btn" id="lcl-close-btn" aria-label="Close">x</button>' +
      "  </div>" +
      '  <div class="lcl-body">' +
      '    <canvas id="lcl-canvas" width="460" height="300"></canvas>' +
      '    <div class="lcl-controls">' +
      '      <div class="lcl-group">' +
      '        <div class="lcl-row"><span>Slope (m)</span><span class="lcl-val" id="lcl-m-val">-0.5</span></div>' +
      '        <input class="lcl-slider" id="lcl-m" type="range" min="-2.0" max="2.0" step="0.1" value="-0.5">' +
      '        <div class="lcl-row"><span>Intercept (b)</span><span class="lcl-val" id="lcl-b-val">4.0</span></div>' +
      '        <input class="lcl-slider" id="lcl-b" type="range" min="-8" max="8" step="0.5" value="4">' +
      '        <button class="lcl-btn lcl-btn-primary" id="lcl-add-btn">Add Line (m*x + b)</button>' +
      '        <button class="lcl-btn" id="lcl-clear-btn">Clear Lines</button>' +
      "      </div>" +
      '      <div class="lcl-group">' +
      '        <div class="lcl-row"><span>Query x</span><span class="lcl-val" id="lcl-x-val">2</span></div>' +
      '        <input class="lcl-slider" id="lcl-x" type="range" min="-10" max="10" step="1" value="2">' +
      "      </div>" +
      "    </div>" +
      "  </div>" +
      '  <div class="lcl-stats"><span id="lcl-stats-text">Ready</span><span>O(log X) Lower Envelope</span></div>' +
      "</div>";

    document.body.appendChild(modal);
    state.modalEl = modal;

    document.getElementById("lcl-m").addEventListener("input", function (e) {
      state.slope = parseFloat(e.target.value);
      document.getElementById("lcl-m-val").textContent = state.slope.toFixed(1);
    });
    document.getElementById("lcl-b").addEventListener("input", function (e) {
      state.intercept = parseFloat(e.target.value);
      document.getElementById("lcl-b-val").textContent = state.intercept.toFixed(1);
    });
    document.getElementById("lcl-x").addEventListener("input", function (e) {
      state.queryX = parseInt(e.target.value, 10);
      document.getElementById("lcl-x-val").textContent = String(state.queryX);
      renderPlot();
    });
    document.getElementById("lcl-add-btn").addEventListener("click", function () {
      addLine(state.tree, state.slope, state.intercept);
      renderPlot();
    });
    document.getElementById("lcl-clear-btn").addEventListener("click", function () {
      state.tree = createLiChaoTree(-10, 10);
      renderPlot();
    });
    document.getElementById("lcl-close-btn").addEventListener("click", closeModal);
    renderPlot();
  }

  function closeModal() {
    if (state.modalEl && state.modalEl.parentNode) {
      state.modalEl.parentNode.removeChild(state.modalEl);
    }
    state.modalEl = null;
  }

  return {
    createLiChaoTree: createLiChaoTree,
    addLine: addLine,
    query: query,
    openModal: openModal,
    closeModal: closeModal
  };
});
