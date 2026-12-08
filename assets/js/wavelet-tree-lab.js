(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeWaveletTreeLab = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  function buildNode(arr, lo, hi) {
    var node = {
      lo: lo,
      hi: hi,
      len: arr.length,
      pref: null,
      left: null,
      right: null
    };
    if (lo === hi || arr.length === 0) {
      return node;
    }
    var mid = Math.floor((lo + hi) / 2);
    var pref = new Int32Array(arr.length + 1);
    var leftArr = [];
    var rightArr = [];
    for (var i = 0; i < arr.length; i++) {
      var goLeft = arr[i] <= mid ? 1 : 0;
      pref[i + 1] = pref[i] + goLeft;
      if (goLeft) leftArr.push(arr[i]);
      else rightArr.push(arr[i]);
    }
    node.pref = pref;
    node.left = buildNode(leftArr, lo, mid);
    node.right = buildNode(rightArr, mid + 1, hi);
    return node;
  }

  function buildWaveletTree(arr) {
    if (!arr || arr.length === 0) {
      return { root: null, length: 0, lo: 0, hi: 0 };
    }
    var lo = arr[0];
    var hi = arr[0];
    for (var i = 1; i < arr.length; i++) {
      if (arr[i] < lo) lo = arr[i];
      if (arr[i] > hi) hi = arr[i];
    }
    return {
      root: buildNode(arr, lo, hi),
      length: arr.length,
      lo: lo,
      hi: hi
    };
  }

  /**
   * Query k-th smallest (1-indexed) in inclusive range [l, r].
   */
  function kthSmallest(tree, l, r, k, trace) {
    if (!tree || !tree.root || l > r || k < 1 || k > r - l + 1) {
      return null;
    }
    var node = tree.root;
    var curL = l;
    var curR = r;
    var curK = k;

    while (node.lo < node.hi) {
      var rankL = node.pref[curL];
      var rankR = node.pref[curR + 1];
      var inLeft = rankR - rankL;
      if (trace) {
        trace.push({ lo: node.lo, hi: node.hi, l: curL, r: curR, k: curK, inLeft: inLeft });
      }
      if (curK <= inLeft) {
        curL = rankL;
        curR = rankR - 1;
        node = node.left;
      } else {
        curK -= inLeft;
        curL = curL - rankL;
        curR = curR - rankR;
        node = node.right;
      }
    }
    if (trace) {
      trace.push({ lo: node.lo, hi: node.hi, l: curL, r: curR, k: curK, leaf: true });
    }
    return node.lo;
  }

  /**
   * Count elements <= x in inclusive range [l, r].
   */
  function countLTE(tree, l, r, x) {
    if (!tree || !tree.root || l > r || x < tree.lo) return 0;
    if (x >= tree.hi) return r - l + 1;

    var node = tree.root;
    var curL = l;
    var curR = r;
    var total = 0;

    while (node && curL <= curR) {
      if (node.lo === node.hi) {
        if (node.lo <= x) total += curR - curL + 1;
        break;
      }
      var mid = Math.floor((node.lo + node.hi) / 2);
      var rankL = node.pref[curL];
      var rankR = node.pref[curR + 1];
      var inLeft = rankR - rankL;
      if (x <= mid) {
        curL = rankL;
        curR = rankR - 1;
        node = node.left;
      } else {
        total += inLeft;
        curL = curL - rankL;
        curR = curR - rankR;
        node = node.right;
      }
    }
    return total;
  }

  /**
   * Count exact occurrences of x in inclusive range [l, r].
   */
  function rangeFreq(tree, l, r, x) {
    return countLTE(tree, l, r, x) - countLTE(tree, l, r, x - 1);
  }

  // --- Browser UI ---
  var state = {
    modalEl: null,
    arr: [5, 1, 8, 3, 9, 2, 7, 4, 6, 3, 8, 1],
    tree: null,
    l: 1,
    r: 8,
    k: 3,
    trace: []
  };

  function drawTree() {
    if (typeof document === "undefined" || !state.tree) return;
    var canvas = document.getElementById("wtl-canvas");
    if (!canvas) return;
    var ctx = canvas.getContext("2d");
    var w = canvas.width;
    var h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    function drawNode(node, x, y, dx, depth) {
      if (!node) return;
      var isActive = state.trace.some(function (t) {
        return t.lo === node.lo && t.hi === node.hi;
      });
      if (node.left) {
        ctx.strokeStyle = "#334155";
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - dx, y + 65);
        ctx.stroke();
        drawNode(node.left, x - dx, y + 65, dx * 0.5, depth + 1);
      }
      if (node.right) {
        ctx.strokeStyle = "#334155";
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + dx, y + 65);
        ctx.stroke();
        drawNode(node.right, x + dx, y + 65, dx * 0.5, depth + 1);
      }

      ctx.fillStyle = isActive ? "#0284c7" : "#1e293b";
      ctx.strokeStyle = isActive ? "#38bdf8" : "#475569";
      ctx.lineWidth = isActive ? 2 : 1;
      ctx.beginPath();
      ctx.roundRect(x - 24, y - 14, 48, 28, 6);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#f8fafc";
      ctx.font = "11px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(node.lo === node.hi ? String(node.lo) : node.lo + ".." + node.hi, x, y);
    }

    drawNode(state.tree.root, w * 0.5, 32, w * 0.24, 0);
  }

  function runQuery() {
    state.trace = [];
    var ans = kthSmallest(state.tree, state.l, state.r, state.k, state.trace);
    drawTree();
    var statsEl = document.getElementById("wtl-stats-text");
    if (statsEl) {
      statsEl.textContent =
        "Query [" + state.l + ", " + state.r + "] k=" + state.k + " -> Answer: " + ans;
    }
  }

  function openModal() {
    if (typeof document === "undefined" || state.modalEl) return;
    state.tree = buildWaveletTree(state.arr);

    var modal = document.createElement("div");
    modal.className = "wtl-modal";
    modal.innerHTML =
      '<div class="wtl-panel">' +
      '  <div class="wtl-header">' +
      '    <h2 class="wtl-title">Wavelet Tree Succinct Query Lab</h2>' +
      '    <button class="wtl-close-btn" id="wtl-close-btn" aria-label="Close">x</button>' +
      "  </div>" +
      '  <div class="wtl-body">' +
      '    <canvas id="wtl-canvas" width="520" height="320"></canvas>' +
      '    <div class="wtl-controls">' +
      '      <div class="wtl-group">' +
      '        <div class="wtl-row"><span>Left (l)</span><span class="wtl-val" id="wtl-l-val">1</span></div>' +
      '        <input class="wtl-slider" id="wtl-l" type="range" min="0" max="11" value="1">' +
      '        <div class="wtl-row"><span>Right (r)</span><span class="wtl-val" id="wtl-r-val">8</span></div>' +
      '        <input class="wtl-slider" id="wtl-r" type="range" min="0" max="11" value="8">' +
      '        <div class="wtl-row"><span>k-th</span><span class="wtl-val" id="wtl-k-val">3</span></div>' +
      '        <input class="wtl-slider" id="wtl-k" type="range" min="1" max="8" value="3">' +
      "      </div>" +
      "    </div>" +
      "  </div>" +
      '  <div class="wtl-stats"><span id="wtl-stats-text">Ready</span><span>Array: [' +
      state.arr.join(", ") +
      "]</span></div>" +
      "</div>";

    document.body.appendChild(modal);
    state.modalEl = modal;

    function syncInputs() {
      state.l = parseInt(document.getElementById("wtl-l").value, 10);
      state.r = Math.max(state.l, parseInt(document.getElementById("wtl-r").value, 10));
      var maxK = state.r - state.l + 1;
      state.k = Math.min(maxK, parseInt(document.getElementById("wtl-k").value, 10));
      document.getElementById("wtl-l-val").textContent = String(state.l);
      document.getElementById("wtl-r-val").textContent = String(state.r);
      document.getElementById("wtl-k-val").textContent = String(state.k);
      runQuery();
    }

    document.getElementById("wtl-l").addEventListener("input", syncInputs);
    document.getElementById("wtl-r").addEventListener("input", syncInputs);
    document.getElementById("wtl-k").addEventListener("input", syncInputs);
    document.getElementById("wtl-close-btn").addEventListener("click", closeModal);
    runQuery();
  }

  function closeModal() {
    if (state.modalEl && state.modalEl.parentNode) {
      state.modalEl.parentNode.removeChild(state.modalEl);
    }
    state.modalEl = null;
  }

  return {
    buildWaveletTree: buildWaveletTree,
    kthSmallest: kthSmallest,
    countLTE: countLTE,
    rangeFreq: rangeFreq,
    openModal: openModal,
    closeModal: closeModal
  };
});
