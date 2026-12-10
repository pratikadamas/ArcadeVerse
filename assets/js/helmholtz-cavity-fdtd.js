(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeHelmholtzCavityFdtd = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  function createAcousticGrid(nx, ny, courant) {
    var w = nx || 80;
    var h = ny || 60;
    var n = w * h;
    return {
      nx: w,
      ny: h,
      courant: typeof courant === "number" ? courant : 0.5,
      p: new Float64Array(n),
      vx: new Float64Array(n),
      vy: new Float64Array(n),
      wall: new Uint8Array(n)
    };
  }

  function helmholtzResonantFreq(c, neckArea, neckLen, volume) {
    return (c / (2.0 * Math.PI)) * Math.sqrt(neckArea / Math.max(1e-9, volume * neckLen));
  }

  function buildHelmholtzCavity(grid, neckLen, cavityWidth) {
    var nx = grid.nx;
    var ny = grid.ny;
    grid.wall.fill(0);
    var wallX = Math.floor(nx * 0.45);
    var neckHalf = 3;
    var cy = Math.floor(ny * 0.5);
    var cavEndX = Math.min(nx - 4, wallX + (neckLen || 8) + (cavityWidth || 24));

    // Neck walls
    for (var x = wallX; x < wallX + (neckLen || 8); x++) {
      for (var y = 4; y < ny - 4; y++) {
        if (Math.abs(y - cy) > neckHalf) {
          grid.wall[y * nx + x] = 1;
        }
      }
    }
    // Cavity back and side walls
    for (var x2 = wallX + (neckLen || 8); x2 <= cavEndX; x2++) {
      grid.wall[4 * nx + x2] = 1;
      grid.wall[(ny - 5) * nx + x2] = 1;
    }
    for (var y2 = 4; y2 <= ny - 5; y2++) {
      grid.wall[y2 * nx + cavEndX] = 1;
    }
  }

  function stepAcousticGrid(grid, srcX, srcY, srcVal) {
    var nx = grid.nx;
    var ny = grid.ny;
    var c2 = grid.courant * grid.courant;

    for (var y = 0; y < ny - 1; y++) {
      for (var x = 0; x < nx - 1; x++) {
        var i = y * nx + x;
        if (grid.wall[i]) {
          grid.vx[i] = 0;
          grid.vy[i] = 0;
          continue;
        }
        grid.vx[i] -= grid.wall[i + 1] ? 0 : grid.p[i + 1] - grid.p[i];
        grid.vy[i] -= grid.wall[i + nx] ? 0 : grid.p[i + nx] - grid.p[i];
      }
    }

    for (var y2 = 1; y2 < ny - 1; y2++) {
      for (var x2 = 1; x2 < nx - 1; x2++) {
        var j = y2 * nx + x2;
        if (grid.wall[j]) {
          grid.p[j] = 0;
          continue;
        }
        var divV = grid.vx[j] - grid.vx[j - 1] + (grid.vy[j] - grid.vy[j - nx]);
        grid.p[j] = (grid.p[j] - c2 * divV) * 0.996;
      }
    }

    if (typeof srcVal === "number") {
      var sIdx = srcY * nx + srcX;
      if (!grid.wall[sIdx]) grid.p[sIdx] += srcVal;
    }
  }

  // --- Browser UI ---
  var state = {
    modalEl: null,
    grid: null,
    freq: 0.18,
    neckLen: 8,
    cavWidth: 24,
    stepCount: 0,
    rafId: null
  };

  function renderAcoustic() {
    if (typeof document === "undefined" || !state.modalEl) return;
    var canvas = document.getElementById("hcf-canvas");
    if (!canvas) return;
    var ctx = canvas.getContext("2d");

    for (var s = 0; s < 2; s++) {
      state.stepCount++;
      var srcVal = Math.sin(state.stepCount * state.freq) * 0.8;
      stepAcousticGrid(state.grid, 14, Math.floor(state.grid.ny / 2), srcVal);
    }

    var nx = state.grid.nx;
    var ny = state.grid.ny;
    var off = document.createElement("canvas");
    off.width = nx;
    off.height = ny;
    var offCtx = off.getContext("2d");
    var img = offCtx.createImageData(nx, ny);

    for (var i = 0; i < nx * ny; i++) {
      if (state.grid.wall[i]) {
        img.data[i * 4] = 71;
        img.data[i * 4 + 1] = 85;
        img.data[i * 4 + 2] = 105;
      } else {
        var p = Math.max(-1, Math.min(1, state.grid.p[i] * 2.5));
        img.data[i * 4] = p > 0 ? Math.round(p * 255) : 10;
        img.data[i * 4 + 1] = Math.round(Math.abs(p) * 110);
        img.data[i * 4 + 2] = p < 0 ? Math.round(-p * 255) : 25;
      }
      img.data[i * 4 + 3] = 255;
    }
    offCtx.putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(off, 0, 0, canvas.width, canvas.height);

    state.rafId = requestAnimationFrame(renderAcoustic);
  }

  function openModal() {
    if (typeof document === "undefined" || state.modalEl) return;
    state.grid = createAcousticGrid(80, 60, 0.5);
    buildHelmholtzCavity(state.grid, state.neckLen, state.cavWidth);

    var modal = document.createElement("div");
    modal.className = "hcf-modal";
    modal.innerHTML =
      '<div class="hcf-panel">' +
      '  <div class="hcf-header">' +
      '    <h2 class="hcf-title">2D FDTD Helmholtz Cavity Resonance Lab</h2>' +
      '    <button class="hcf-close-btn" id="hcf-close-btn" aria-label="Close">x</button>' +
      "  </div>" +
      '  <div class="hcf-body">' +
      '    <canvas id="hcf-canvas" width="400" height="300"></canvas>' +
      '    <div class="hcf-controls">' +
      '      <div class="hcf-group">' +
      '        <div class="hcf-row"><span>Drive Freq</span><span class="hcf-val" id="hcf-f-val">0.18</span></div>' +
      '        <input class="hcf-slider" id="hcf-freq" type="range" min="0.05" max="0.45" step="0.01" value="0.18">' +
      '        <div class="hcf-row"><span>Neck Length</span><span class="hcf-val" id="hcf-n-val">8</span></div>' +
      '        <input class="hcf-slider" id="hcf-neck" type="range" min="4" max="16" step="1" value="8">' +
      '        <div class="hcf-row"><span>Cavity Width</span><span class="hcf-val" id="hcf-v-val">24</span></div>' +
      '        <input class="hcf-slider" id="hcf-cav" type="range" min="10" max="32" step="2" value="24">' +
      "      </div>" +
      "    </div>" +
      "  </div>" +
      '  <div class="hcf-stats"><span>Staggered Yee Acoustic Grid</span><span>f0 ~ 1 / sqrt(V * L)</span></div>' +
      "</div>";

    document.body.appendChild(modal);
    state.modalEl = modal;

    document.getElementById("hcf-freq").addEventListener("input", function (e) {
      state.freq = parseFloat(e.target.value);
      document.getElementById("hcf-f-val").textContent = state.freq.toFixed(2);
    });
    document.getElementById("hcf-neck").addEventListener("input", function (e) {
      state.neckLen = parseInt(e.target.value, 10);
      document.getElementById("hcf-n-val").textContent = String(state.neckLen);
      buildHelmholtzCavity(state.grid, state.neckLen, state.cavWidth);
    });
    document.getElementById("hcf-cav").addEventListener("input", function (e) {
      state.cavWidth = parseInt(e.target.value, 10);
      document.getElementById("hcf-v-val").textContent = String(state.cavWidth);
      buildHelmholtzCavity(state.grid, state.neckLen, state.cavWidth);
    });
    document.getElementById("hcf-close-btn").addEventListener("click", closeModal);
    renderAcoustic();
  }

  function closeModal() {
    if (state.rafId) cancelAnimationFrame(state.rafId);
    if (state.modalEl && state.modalEl.parentNode) {
      state.modalEl.parentNode.removeChild(state.modalEl);
    }
    state.modalEl = null;
  }

  return {
    createAcousticGrid: createAcousticGrid,
    helmholtzResonantFreq: helmholtzResonantFreq,
    buildHelmholtzCavity: buildHelmholtzCavity,
    stepAcousticGrid: stepAcousticGrid,
    openModal: openModal,
    closeModal: closeModal
  };
});
