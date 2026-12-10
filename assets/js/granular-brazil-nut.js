(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeGranularBrazilNut = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  function createGranularBed(opts) {
    var o = opts || {};
    var w = o.width || 240;
    var h = o.height || 280;
    var grains = [];

    var intruder = {
      x: w * 0.5,
      y: h - 32,
      vx: 0,
      vy: 0,
      r: 18,
      m: 3.5,
      isIntruder: true
    };
    grains.push(intruder);

    var cols = 10;
    var rows = 6;
    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        var gx = 24 + c * 20 + (r % 2) * 8;
        var gy = h - 75 - r * 16;
        grains.push({
          x: gx,
          y: gy,
          vx: (Math.sin(r * 7 + c) * 5),
          vy: 0,
          r: 6.5,
          m: 1.0,
          isIntruder: false
        });
      }
    }

    return {
      width: w,
      height: h,
      gravity: typeof o.gravity === "number" ? o.gravity : 950,
      shakeAmp: typeof o.shakeAmp === "number" ? o.shakeAmp : 14,
      shakeFreq: typeof o.shakeFreq === "number" ? o.shakeFreq : 24,
      time: 0,
      grains: grains,
      intruder: intruder
    };
  }

  function stepGranularBed(bed, dt) {
    bed.time += dt;
    var floorY = bed.height - 12 + Math.sin(bed.time * bed.shakeFreq) * bed.shakeAmp;
    var floorVy = Math.cos(bed.time * bed.shakeFreq) * bed.shakeAmp * bed.shakeFreq;
    var list = bed.grains;
    var n = list.length;
    var kSpring = 8000;
    var damp = 24;

    for (var i = 0; i < n; i++) {
      list[i].vy += bed.gravity * dt;
    }

    // Pairwise inelastic soft-sphere collisions
    for (var a = 0; a < n; a++) {
      var ga = list[a];
      for (var b = a + 1; b < n; b++) {
        var gb = list[b];
        var dx = gb.x - ga.x;
        var dy = gb.y - ga.y;
        var minDist = ga.r + gb.r;
        var d2 = dx * dx + dy * dy;
        if (d2 >= minDist * minDist || d2 < 1e-8) continue;

        var dist = Math.sqrt(d2);
        var nx = dx / dist;
        var ny = dy / dist;
        var overlap = minDist - dist;
        var rvx = gb.vx - ga.vx;
        var rvy = gb.vy - ga.vy;
        var vn = rvx * nx + rvy * ny;
        var fn = kSpring * overlap - damp * vn;
        if (fn < 0) fn = 0;

        var fx = fn * nx;
        var fy = fn * ny;
        ga.vx -= (fx / ga.m) * dt;
        ga.vy -= (fy / ga.m) * dt;
        gb.vx += (fx / gb.m) * dt;
        gb.vy += (fy / gb.m) * dt;
      }
    }

    // Integrate & wall/shaker-floor collisions
    for (var k = 0; k < n; k++) {
      var g = list[k];
      g.x += g.vx * dt;
      g.y += g.vy * dt;

      if (g.x - g.r < 6) {
        g.x = 6 + g.r;
        g.vx = Math.abs(g.vx) * 0.6;
      } else if (g.x + g.r > bed.width - 6) {
        g.x = bed.width - 6 - g.r;
        g.vx = -Math.abs(g.vx) * 0.6;
      }

      if (g.y + g.r > floorY) {
        g.y = floorY - g.r;
        g.vy = floorVy - Math.abs(g.vy - floorVy) * 0.35;
      }
      if (g.y - g.r < 6) {
        g.y = 6 + g.r;
        g.vy = Math.abs(g.vy) * 0.4;
      }
    }
  }

  function getIntruderHeight(bed) {
    var sumY = 0;
    var count = 0;
    for (var i = 0; i < bed.grains.length; i++) {
      if (!bed.grains[i].isIntruder) {
        sumY += bed.grains[i].y;
        count++;
      }
    }
    var meanGrainY = count > 0 ? sumY / count : bed.height;
    return {
      intruderHeight: bed.height - bed.intruder.y,
      meanGrainHeight: bed.height - meanGrainY
    };
  }

  // --- Browser UI ---
  var state = {
    modalEl: null,
    bed: null,
    rafId: null
  };

  function renderBed() {
    if (typeof document === "undefined" || !state.modalEl) return;
    var canvas = document.getElementById("gbn-canvas");
    if (!canvas) return;
    var ctx = canvas.getContext("2d");

    for (var s = 0; s < 3; s++) {
      stepGranularBed(state.bed, 0.004);
    }

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    var floorY = state.bed.height - 12 + Math.sin(state.bed.time * state.bed.shakeFreq) * state.bed.shakeAmp;
    ctx.fillStyle = "#334155";
    ctx.fillRect(0, floorY, canvas.width, canvas.height - floorY);

    for (var i = 0; i < state.bed.grains.length; i++) {
      var g = state.bed.grains[i];
      ctx.fillStyle = g.isIntruder ? "#f59e0b" : "#38bdf8";
      ctx.beginPath();
      ctx.arc(g.x, g.y, g.r, 0, Math.PI * 2);
      ctx.fill();
    }

    var hStats = getIntruderHeight(state.bed);
    var statsEl = document.getElementById("gbn-stats-text");
    if (statsEl) {
      statsEl.textContent =
        "Intruder Y: " +
        hStats.intruderHeight.toFixed(1) +
        " | Bed Mean Y: " +
        hStats.meanGrainHeight.toFixed(1);
    }
    state.rafId = requestAnimationFrame(renderBed);
  }

  function openModal() {
    if (typeof document === "undefined" || state.modalEl) return;
    state.bed = createGranularBed({ width: 240, height: 280 });

    var modal = document.createElement("div");
    modal.className = "gbn-modal";
    modal.innerHTML =
      '<div class="gbn-panel">' +
      '  <div class="gbn-header">' +
      '    <h2 class="gbn-title">Granular Bed Convection (Brazil-Nut Effect)</h2>' +
      '    <button class="gbn-close-btn" id="gbn-close-btn" aria-label="Close">x</button>' +
      "  </div>" +
      '  <div class="gbn-body">' +
      '    <canvas id="gbn-canvas" width="240" height="280"></canvas>' +
      '    <div class="gbn-controls">' +
      '      <div class="gbn-group">' +
      '        <div class="gbn-row"><span>Shake Amp</span><span class="gbn-val" id="gbn-amp-val">14</span></div>' +
      '        <input class="gbn-slider" id="gbn-amp" type="range" min="0" max="26" value="14">' +
      '        <div class="gbn-row"><span>Shake Freq</span><span class="gbn-val" id="gbn-freq-val">24</span></div>' +
      '        <input class="gbn-slider" id="gbn-freq" type="range" min="8" max="40" value="24">' +
      '        <button class="gbn-btn" id="gbn-reset-btn">Reset Bed</button>' +
      "      </div>" +
      "    </div>" +
      "  </div>" +
      '  <div class="gbn-stats"><span id="gbn-stats-text">Ready</span><span>Void-Filling Percolation</span></div>' +
      "</div>";

    document.body.appendChild(modal);
    state.modalEl = modal;

    document.getElementById("gbn-amp").addEventListener("input", function (e) {
      state.bed.shakeAmp = parseInt(e.target.value, 10);
      document.getElementById("gbn-amp-val").textContent = String(state.bed.shakeAmp);
    });
    document.getElementById("gbn-freq").addEventListener("input", function (e) {
      state.bed.shakeFreq = parseInt(e.target.value, 10);
      document.getElementById("gbn-freq-val").textContent = String(state.bed.shakeFreq);
    });
    document.getElementById("gbn-reset-btn").addEventListener("click", function () {
      state.bed = createGranularBed({
        width: 240,
        height: 280,
        shakeAmp: state.bed.shakeAmp,
        shakeFreq: state.bed.shakeFreq
      });
    });
    document.getElementById("gbn-close-btn").addEventListener("click", closeModal);
    renderBed();
  }

  function closeModal() {
    if (state.rafId) cancelAnimationFrame(state.rafId);
    if (state.modalEl && state.modalEl.parentNode) {
      state.modalEl.parentNode.removeChild(state.modalEl);
    }
    state.modalEl = null;
  }

  return {
    createGranularBed: createGranularBed,
    stepGranularBed: stepGranularBed,
    getIntruderHeight: getIntruderHeight,
    openModal: openModal,
    closeModal: closeModal
  };
});
