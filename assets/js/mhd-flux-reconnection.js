(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeMhdFluxReconnection = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  function createMhdGrid(nx, ny, opts) {
    var w = nx || 48;
    var h = ny || 48;
    var o = opts || {};
    var n = w * h;
    var az = new Float64Array(n);
    for (var y = 0; y < h; y++) {
      var nyNorm = (2 * Math.PI * y) / h;
      for (var x = 0; x < w; x++) {
        var nxNorm = (2 * Math.PI * x) / w;
        az[y * w + x] = Math.cos(nyNorm) + 0.15 * Math.cos(nxNorm);
      }
    }
    return {
      nx: w,
      ny: h,
      dx: 1.0 / w,
      eta: typeof o.eta === "number" ? o.eta : 0.002,
      nu: typeof o.nu === "number" ? o.nu : 0.001,
      az: az,
      omega: new Float64Array(n),
      psi: new Float64Array(n)
    };
  }

  function solvePsi(grid, iters) {
    var nx = grid.nx;
    var ny = grid.ny;
    var dx2 = grid.dx * grid.dx;
    var steps = iters || 12;
    for (var it = 0; it < steps; it++) {
      for (var y = 0; y < ny; y++) {
        var ym = (y - 1 + ny) % ny;
        var yp = (y + 1) % ny;
        for (var x = 0; x < nx; x++) {
          var xm = (x - 1 + nx) % nx;
          var xp = (x + 1) % nx;
          var i = y * nx + x;
          grid.psi[i] =
            0.25 *
            (grid.psi[y * nx + xp] +
              grid.psi[y * nx + xm] +
              grid.psi[yp * nx + x] +
              grid.psi[ym * nx + x] +
              dx2 * grid.omega[i]);
        }
      }
    }
  }

  function stepMhd(grid, dt) {
    var nx = grid.nx;
    var ny = grid.ny;
    var dx = grid.dx;
    var inv2dx = 0.5 / dx;
    var invDx2 = 1.0 / (dx * dx);

    solvePsi(grid, 10);

    var jz = new Float64Array(nx * ny);
    for (var y = 0; y < ny; y++) {
      var ym = (y - 1 + ny) % ny;
      var yp = (y + 1) % ny;
      for (var x = 0; x < nx; x++) {
        var xm = (x - 1 + nx) % nx;
        var xp = (x + 1) % nx;
        var i = y * nx + x;
        jz[i] =
          -(
            grid.az[y * nx + xp] +
            grid.az[y * nx + xm] +
            grid.az[yp * nx + x] +
            grid.az[ym * nx + x] -
            4.0 * grid.az[i]
          ) * invDx2;
      }
    }

    var nextAz = new Float64Array(nx * ny);
    var nextOmega = new Float64Array(nx * ny);

    for (var y2 = 0; y2 < ny; y2++) {
      var ym2 = (y2 - 1 + ny) % ny;
      var yp2 = (y2 + 1) % ny;
      for (var x2 = 0; x2 < nx; x2++) {
        var xm2 = (x2 - 1 + nx) % nx;
        var xp2 = (x2 + 1) % nx;
        var idx = y2 * nx + x2;

        var u = (grid.psi[yp2 * nx + x2] - grid.psi[ym2 * nx + x2]) * inv2dx;
        var v = -(grid.psi[y2 * nx + xp2] - grid.psi[y2 * nx + xm2]) * inv2dx;

        var dAzDx = (grid.az[y2 * nx + xp2] - grid.az[y2 * nx + xm2]) * inv2dx;
        var dAzDy = (grid.az[yp2 * nx + x2] - grid.az[ym2 * nx + x2]) * inv2dx;

        var bx = dAzDy;
        var by = -dAzDx;

        var dJzDx = (jz[y2 * nx + xp2] - jz[y2 * nx + xm2]) * inv2dx;
        var dJzDy = (jz[yp2 * nx + x2] - jz[ym2 * nx + x2]) * inv2dx;

        var dWDx = (grid.omega[y2 * nx + xp2] - grid.omega[y2 * nx + xm2]) * inv2dx;
        var dWDy = (grid.omega[yp2 * nx + x2] - grid.omega[ym2 * nx + x2]) * inv2dx;
        var lapW =
          (grid.omega[y2 * nx + xp2] +
            grid.omega[y2 * nx + xm2] +
            grid.omega[yp2 * nx + x2] +
            grid.omega[ym2 * nx + x2] -
            4.0 * grid.omega[idx]) *
          invDx2;

        nextAz[idx] = grid.az[idx] + dt * (-u * dAzDx - v * dAzDy - grid.eta * jz[idx]);
        nextOmega[idx] =
          grid.omega[idx] +
          dt * (-u * dWDx - v * dWDy + bx * dJzDx + by * dJzDy + grid.nu * lapW);
      }
    }

    grid.az = nextAz;
    grid.omega = nextOmega;
  }

  function computeMhdDiagnostics(grid) {
    var nx = grid.nx;
    var ny = grid.ny;
    var dx = grid.dx;
    var inv2dx = 0.5 / dx;
    var area = dx * dx;

    var bxArr = new Float64Array(nx * ny);
    var byArr = new Float64Array(nx * ny);
    var magEnergy = 0;

    for (var y = 0; y < ny; y++) {
      var ym = (y - 1 + ny) % ny;
      var yp = (y + 1) % ny;
      for (var x = 0; x < nx; x++) {
        var xm = (x - 1 + nx) % nx;
        var xp = (x + 1) % nx;
        var i = y * nx + x;
        var bx = (grid.az[yp * nx + x] - grid.az[ym * nx + x]) * inv2dx;
        var by = -(grid.az[y * nx + xp] - grid.az[y * nx + xm]) * inv2dx;
        bxArr[i] = bx;
        byArr[i] = by;
        magEnergy += 0.5 * (bx * bx + by * by) * area;
      }
    }

    var maxDivB = 0;
    for (var y2 = 0; y2 < ny; y2++) {
      var ym2 = (y2 - 1 + ny) % ny;
      var yp2 = (y2 + 1) % ny;
      for (var x2 = 0; x2 < nx; x2++) {
        var xm2 = (x2 - 1 + nx) % nx;
        var xp2 = (x2 + 1) % nx;
        var divB =
          (bxArr[y2 * nx + xp2] - bxArr[y2 * nx + xm2]) * inv2dx +
          (byArr[yp2 * nx + x2] - byArr[ym2 * nx + x2]) * inv2dx;
        if (Math.abs(divB) > maxDivB) maxDivB = Math.abs(divB);
      }
    }

    return {
      maxDivB: maxDivB,
      magneticEnergy: magEnergy
    };
  }

  // --- Browser UI ---
  var state = {
    modalEl: null,
    grid: null,
    rafId: null
  };

  function renderMhd() {
    if (typeof document === "undefined" || !state.modalEl) return;
    var canvas = document.getElementById("mhd-canvas");
    if (!canvas) return;
    var ctx = canvas.getContext("2d");

    stepMhd(state.grid, 0.0004);

    var nx = state.grid.nx;
    var ny = state.grid.ny;
    var off = document.createElement("canvas");
    off.width = nx;
    off.height = ny;
    var offCtx = off.getContext("2d");
    var img = offCtx.createImageData(nx, ny);

    for (var i = 0; i < nx * ny; i++) {
      var az = state.grid.az[i];
      var contour = Math.abs(Math.sin(az * 10.0)) < 0.15 ? 220 : 0;
      img.data[i * 4] = Math.min(255, Math.round(Math.max(0, az) * 180) + contour);
      img.data[i * 4 + 1] = Math.min(255, Math.round(Math.abs(az) * 120) + contour);
      img.data[i * 4 + 2] = Math.min(255, Math.round(Math.max(0, -az) * 220) + contour);
      img.data[i * 4 + 3] = 255;
    }
    offCtx.putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(off, 0, 0, canvas.width, canvas.height);

    state.rafId = requestAnimationFrame(renderMhd);
  }

  function openModal() {
    if (typeof document === "undefined" || state.modalEl) return;
    state.grid = createMhdGrid(48, 48, { eta: 0.002, nu: 0.001 });

    var modal = document.createElement("div");
    modal.className = "mhd-modal";
    modal.innerHTML =
      '<div class="mhd-panel">' +
      '  <div class="mhd-header">' +
      '    <h2 class="mhd-title">2D Resistive MHD Flux-Rope Reconnection</h2>' +
      '    <button class="mhd-close-btn" id="mhd-close-btn" aria-label="Close">x</button>' +
      "  </div>" +
      '  <div class="mhd-body">' +
      '    <canvas id="mhd-canvas" width="320" height="320"></canvas>' +
      '    <div class="mhd-controls">' +
      '      <div class="mhd-group">' +
      '        <div class="mhd-row"><span>Resistivity (eta)</span><span class="mhd-val" id="mhd-eta-val">0.002</span></div>' +
      '        <input class="mhd-slider" id="mhd-eta" type="range" min="0.0005" max="0.01" step="0.0005" value="0.002">' +
      '        <button class="mhd-btn" id="mhd-reset-btn">Reset Current Sheet</button>' +
      "      </div>" +
      "    </div>" +
      "  </div>" +
      '  <div class="mhd-stats"><span>div(B) = 0 Solenoidal</span><span>X-Point Magnetic Reconnection</span></div>' +
      "</div>";

    document.body.appendChild(modal);
    state.modalEl = modal;

    document.getElementById("mhd-eta").addEventListener("input", function (e) {
      state.grid.eta = parseFloat(e.target.value);
      document.getElementById("mhd-eta-val").textContent = state.grid.eta.toFixed(4);
    });
    document.getElementById("mhd-reset-btn").addEventListener("click", function () {
      state.grid = createMhdGrid(48, 48, { eta: state.grid.eta, nu: 0.001 });
    });
    document.getElementById("mhd-close-btn").addEventListener("click", closeModal);
    renderMhd();
  }

  function closeModal() {
    if (state.rafId) cancelAnimationFrame(state.rafId);
    if (state.modalEl && state.modalEl.parentNode) {
      state.modalEl.parentNode.removeChild(state.modalEl);
    }
    state.modalEl = null;
  }

  return {
    createMhdGrid: createMhdGrid,
    stepMhd: stepMhd,
    computeMhdDiagnostics: computeMhdDiagnostics,
    openModal: openModal,
    closeModal: closeModal
  };
});
