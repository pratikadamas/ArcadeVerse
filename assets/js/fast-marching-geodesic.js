(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeFastMarchingGeodesic = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  /**
   * Binary Min-Heap for Fast Marching Method (FMM) trial nodes.
   */
  function MinHeap() {
    this.items = [];
  }

  MinHeap.prototype.size = function () {
    return this.items.length;
  };

  MinHeap.prototype.push = function (idx, time) {
    this.items.push({ idx: idx, time: time });
    this._bubbleUp(this.items.length - 1);
  };

  MinHeap.prototype.pop = function () {
    var top = this.items[0];
    var last = this.items.pop();
    if (this.items.length > 0) {
      this.items[0] = last;
      this._sinkDown(0);
    }
    return top;
  };

  MinHeap.prototype._bubbleUp = function (n) {
    var item = this.items[n];
    while (n > 0) {
      var parentN = (n - 1) >> 1;
      var parent = this.items[parentN];
      if (item.time >= parent.time) break;
      this.items[parentN] = item;
      this.items[n] = parent;
      n = parentN;
    }
  };

  MinHeap.prototype._sinkDown = function (n) {
    var length = this.items.length;
    var item = this.items[n];
    while (true) {
      var leftN = (n << 1) + 1;
      var rightN = leftN + 1;
      var swap = -1;
      if (leftN < length && this.items[leftN].time < item.time) {
        swap = leftN;
      }
      if (rightN < length) {
        var cmpTime = swap === -1 ? item.time : this.items[swap].time;
        if (this.items[rightN].time < cmpTime) {
          swap = rightN;
        }
      }
      if (swap === -1) break;
      this.items[n] = this.items[swap];
      this.items[swap] = item;
      n = swap;
    }
  };

  /**
   * Solve 2D Eikonal quadratic upwind update: |grad T| = 1 / F
   */
  function solveEikonalQuadratic(tx, ty, speed) {
    var f = Math.max(1e-5, speed);
    var invF = 1.0 / f;
    var tMin = Math.min(tx, ty);
    var tMax = Math.max(tx, ty);
    if (!isFinite(tMin)) return Infinity;
    if (!isFinite(tMax) || tMax - tMin >= invF) {
      return tMin + invF;
    }
    var diff = tx - ty;
    var disc = 2.0 * invF * invF - diff * diff;
    if (disc < 0) return tMin + invF;
    return 0.5 * (tx + ty + Math.sqrt(disc));
  }

  /**
   * Run Fast Marching Method on a 2D speedField.
   * sources: Array of { x, y }
   */
  function solveFastMarching(width, height, speedField, sources) {
    var total = width * height;
    var T = new Float64Array(total);
    var status = new Uint8Array(total); // 0: FAR, 1: TRIAL, 2: KNOWN
    var order = [];
    var heap = new MinHeap();

    for (var i = 0; i < total; i++) {
      T[i] = Infinity;
    }

    var dirs = [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1]
    ];

    for (var s = 0; s < sources.length; s++) {
      var sx = Math.max(0, Math.min(width - 1, Math.round(sources[s].x)));
      var sy = Math.max(0, Math.min(height - 1, Math.round(sources[s].y)));
      var sIdx = sy * width + sx;
      T[sIdx] = 0;
      status[sIdx] = 2;
      order.push(sIdx);
      heap.push(sIdx, 0);
    }

    while (heap.size() > 0) {
      var node = heap.pop();
      var idx = node.idx;
      if (node.time > T[idx]) continue;

      if (status[idx] !== 2) {
        status[idx] = 2;
        order.push(idx);
      }

      var x = idx % width;
      var y = (idx / width) | 0;

      for (var d = 0; d < 4; d++) {
        var nx = x + dirs[d][0];
        var ny = y + dirs[d][1];
        if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
        var nIdx = ny * width + nx;
        if (status[nIdx] === 2) continue;

        var left = nx > 0 ? T[ny * width + (nx - 1)] : Infinity;
        var right = nx < width - 1 ? T[ny * width + (nx + 1)] : Infinity;
        var up = ny > 0 ? T[(ny - 1) * width + nx] : Infinity;
        var down = ny < height - 1 ? T[(ny + 1) * width + nx] : Infinity;

        var tx = Math.min(left, right);
        var ty = Math.min(up, down);
        var newT = solveEikonalQuadratic(tx, ty, speedField[nIdx]);

        if (newT < T[nIdx]) {
          T[nIdx] = newT;
          status[nIdx] = 1;
          heap.push(nIdx, newT);
        }
      }
    }

    return {
      width: width,
      height: height,
      arrivalTime: T,
      order: order
    };
  }

  /**
   * Bilinear sample of arrivalTime at continuous (x, y).
   */
  function sampleArrival(T, width, height, x, y) {
    var cx = Math.max(0, Math.min(width - 1.001, x));
    var cy = Math.max(0, Math.min(height - 1.001, y));
    var x0 = cx | 0;
    var y0 = cy | 0;
    var x1 = Math.min(width - 1, x0 + 1);
    var y1 = Math.min(height - 1, y0 + 1);
    var fx = cx - x0;
    var fy = cy - y0;

    var v00 = T[y0 * width + x0];
    var v10 = T[y0 * width + x1];
    var v01 = T[y1 * width + x0];
    var v11 = T[y1 * width + x1];
    if (!isFinite(v00) || !isFinite(v10) || !isFinite(v01) || !isFinite(v11)) {
      return T[Math.round(cy) * width + Math.round(cx)];
    }
    var top = v00 * (1 - fx) + v10 * fx;
    var bot = v01 * (1 - fx) + v11 * fx;
    return top * (1 - fy) + bot * fy;
  }

  /**
   * Extract continuous geodesic shortest path via gradient descent on arrivalTime.
   */
  function extractGeodesicPath(T, width, height, startX, startY, targetX, targetY, stepSize) {
    var step = stepSize || 0.75;
    var maxSteps = width * height * 2;
    var path = [{ x: targetX, y: targetY }];
    var cx = targetX;
    var cy = targetY;

    for (var i = 0; i < maxSteps; i++) {
      var dxStart = cx - startX;
      var dyStart = cy - startY;
      if (dxStart * dxStart + dyStart * dyStart < 2.25) {
        path.push({ x: startX, y: startY });
        break;
      }

      var gx =
        sampleArrival(T, width, height, cx + 0.5, cy) -
        sampleArrival(T, width, height, cx - 0.5, cy);
      var gy =
        sampleArrival(T, width, height, cx, cy + 0.5) -
        sampleArrival(T, width, height, cx, cy - 0.5);
      var mag = Math.sqrt(gx * gx + gy * gy);
      if (!isFinite(mag) || mag < 1e-6) break;

      cx -= (gx / mag) * step;
      cy -= (gy / mag) * step;
      cx = Math.max(0, Math.min(width - 1, cx));
      cy = Math.max(0, Math.min(height - 1, cy));
      path.push({ x: cx, y: cy });
    }
    return path;
  }

  // --- Browser UI ---
  var state = {
    modalEl: null,
    gridW: 120,
    gridH: 80,
    speedField: null,
    source: { x: 16, y: 40 },
    target: { x: 104, y: 40 },
    brushSpeed: 0.25,
    brushRadius: 6,
    painting: false
  };

  function initField() {
    var total = state.gridW * state.gridH;
    state.speedField = new Float32Array(total);
    for (var i = 0; i < total; i++) {
      state.speedField[i] = 1.0;
    }
  }

  function renderSolver() {
    if (typeof document === "undefined") return;
    var canvas = document.getElementById("fmg-canvas");
    if (!canvas) return;
    var ctx = canvas.getContext("2d");
    var w = state.gridW;
    var h = state.gridH;
    var res = solveFastMarching(w, h, state.speedField, [state.source]);
    var path = extractGeodesicPath(
      res.arrivalTime,
      w,
      h,
      state.source.x,
      state.source.y,
      state.target.x,
      state.target.y,
      0.75
    );

    var off = document.createElement("canvas");
    off.width = w;
    off.height = h;
    var offCtx = off.getContext("2d");
    var img = offCtx.createImageData(w, h);
    var data = img.data;

    for (var i = 0; i < w * h; i++) {
      var spd = state.speedField[i];
      var t = res.arrivalTime[i];
      var contour = isFinite(t) ? Math.sin(t * 0.45) * 0.5 + 0.5 : 0;
      var r = 15;
      var g = 25;
      var b = 45;
      if (spd < 0.4) {
        r = 90;
        g = 45;
        b = 30;
      } else if (spd > 1.5) {
        r = 35;
        g = 95;
        b = 120;
      }
      var cBoost = Math.floor(contour * 55);
      data[i * 4] = Math.min(255, r + cBoost);
      data[i * 4 + 1] = Math.min(255, g + cBoost);
      data[i * 4 + 2] = Math.min(255, b + cBoost);
      data[i * 4 + 3] = 255;
    }
    offCtx.putImageData(img, 0, 0);

    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(off, 0, 0, canvas.width, canvas.height);

    var sx = canvas.width / w;
    var sy = canvas.height / h;
    ctx.strokeStyle = "#facc15";
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (var p = 0; p < path.length; p++) {
      var px = path[p].x * sx;
      var py = path[p].y * sy;
      if (p === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    ctx.fillStyle = "#22c55e";
    ctx.beginPath();
    ctx.arc(state.source.x * sx, state.source.y * sy, 6, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#ef4444";
    ctx.beginPath();
    ctx.arc(state.target.x * sx, state.target.y * sy, 6, 0, Math.PI * 2);
    ctx.fill();

    var targetTime = res.arrivalTime[state.target.y * w + state.target.x];
    var statsEl = document.getElementById("fmg-stats-text");
    if (statsEl) {
      statsEl.textContent =
        "Target Arrival T: " +
        (isFinite(targetTime) ? targetTime.toFixed(2) : "INF") +
        " | Path Nodes: " +
        path.length;
    }
  }

  function paintAt(clientX, clientY) {
    var canvas = document.getElementById("fmg-canvas");
    if (!canvas) return;
    var rect = canvas.getBoundingClientRect();
    var gx = Math.floor(((clientX - rect.left) / rect.width) * state.gridW);
    var gy = Math.floor(((clientY - rect.top) / rect.height) * state.gridH);
    var r2 = state.brushRadius * state.brushRadius;
    for (var dy = -state.brushRadius; dy <= state.brushRadius; dy++) {
      for (var dx = -state.brushRadius; dx <= state.brushRadius; dx++) {
        if (dx * dx + dy * dy > r2) continue;
        var nx = gx + dx;
        var ny = gy + dy;
        if (nx >= 0 && nx < state.gridW && ny >= 0 && ny < state.gridH) {
          state.speedField[ny * state.gridW + nx] = state.brushSpeed;
        }
      }
    }
    renderSolver();
  }

  function openModal() {
    if (typeof document === "undefined" || state.modalEl) return;
    if (!state.speedField) initField();

    var modal = document.createElement("div");
    modal.className = "fmg-modal";
    modal.innerHTML =
      '<div class="fmg-panel">' +
      '  <div class="fmg-header">' +
      '    <h2 class="fmg-title">2D Eikonal / Fast-Marching Geodesic Solver</h2>' +
      '    <button class="fmg-close-btn" id="fmg-close-btn" aria-label="Close">x</button>' +
      "  </div>" +
      '  <div class="fmg-body">' +
      '    <canvas id="fmg-canvas" width="480" height="320"></canvas>' +
      '    <div class="fmg-controls">' +
      '      <div class="fmg-group">' +
      '        <div class="fmg-label">Terrain Brush</div>' +
      '        <button class="fmg-btn fmg-active" data-spd="0.25">Slow Mud (0.25x)</button>' +
      '        <button class="fmg-btn" data-spd="1.0">Normal Ground (1.0x)</button>' +
      '        <button class="fmg-btn" data-spd="2.5">Fast Road (2.5x)</button>' +
      '        <button class="fmg-btn" id="fmg-reset-btn">Reset Terrain</button>' +
      "      </div>" +
      "    </div>" +
      "  </div>" +
      '  <div class="fmg-stats"><span id="fmg-stats-text">Ready</span><span>Drag on map to paint terrain</span></div>' +
      "</div>";

    document.body.appendChild(modal);
    state.modalEl = modal;

    var canvas = document.getElementById("fmg-canvas");
    canvas.addEventListener("mousedown", function (e) {
      state.painting = true;
      paintAt(e.clientX, e.clientY);
    });
    window.addEventListener("mousemove", function (e) {
      if (state.painting) paintAt(e.clientX, e.clientY);
    });
    window.addEventListener("mouseup", function () {
      state.painting = false;
    });

    var btns = modal.querySelectorAll(".fmg-btn[data-spd]");
    btns.forEach(function (btn) {
      btn.addEventListener("click", function () {
        btns.forEach(function (b) {
          b.classList.remove("fmg-active");
        });
        btn.classList.add("fmg-active");
        state.brushSpeed = parseFloat(btn.getAttribute("data-spd"));
      });
    });

    document.getElementById("fmg-reset-btn").addEventListener("click", function () {
      initField();
      renderSolver();
    });
    document.getElementById("fmg-close-btn").addEventListener("click", closeModal);
    renderSolver();
  }

  function closeModal() {
    if (state.modalEl && state.modalEl.parentNode) {
      state.modalEl.parentNode.removeChild(state.modalEl);
    }
    state.modalEl = null;
  }

  return {
    MinHeap: MinHeap,
    solveEikonalQuadratic: solveEikonalQuadratic,
    solveFastMarching: solveFastMarching,
    extractGeodesicPath: extractGeodesicPath,
    openModal: openModal,
    closeModal: closeModal
  };
});
