(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeRayleighBenardConvection = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  function createConvectionGrid(nx, ny, opts) {
    var w = nx || 64;
    var h = ny || 32;
    var o = opts || {};
    var n = w * h;
    var temp = new Float64Array(n);
    for (var y = 0; y < h; y++) {
      var baseT = y / (h - 1);
      for (var x = 0; x < w; x++) {
        var pert = 0.02 * Math.sin((2 * Math.PI * x) / w) * Math.sin((Math.PI * y) / (h - 1));
        temp[y * w + x] = Math.max(0, Math.min(1, baseT + pert));
      }
    }
    return {
      nx: w,
      ny: h,
      dx: 1.0 / (h - 1),
      ra: typeof o.ra === "number" ? o.ra : 4000,
      pr: typeof o.pr === "number" ? o.pr : 1.0,
      omega: new Float64Array(n),
      psi: new Float64Array(n),
      temp: temp
    };
  }

  function solvePsi(grid, iters) {
    var nx = grid.nx;
    var ny = grid.ny;
    var dx2 = grid.dx * grid.dx;
    var steps = iters || 16;
    for (var it = 0; it < steps; it++) {
      for (var y = 1; y < ny - 1; y++) {
        for (var x = 0; x < nx; x++) {
          var xm = (x - 1 + nx) % nx;
          var xp = (x + 1) % nx;
          var i = y * nx + x;
          grid.psi[i] =
            0.25 *
            (grid.psi[y * nx + xp] +
              grid.psi[y * nx + xm] +
              grid.psi[(y + 1) * nx + x] +
              grid.psi[(y - 1) * nx + x] +
              dx2 * grid.omega[i]);
        }
      }
    }
  }

  function stepConvection(grid, dt) {
    var nx = grid.nx;
    var ny = grid.ny;
    var dx = grid.dx;
    var inv2dx = 0.5 / dx;
    var invDx2 = 1.0 / (dx * dx);

    solvePsi(grid, 14);

    var nextOmega = new Float64Array(nx * ny);
    var nextTemp = new Float64Array(nx * ny);

    for (var y = 1; y < ny - 1; y++) {
      for (var x = 0; x < nx; x++) {
        var xm = (x - 1 + nx) % nx;
        var xp = (x + 1) % nx;
        var i = y * nx + x;

        var u = (grid.psi[(y + 1) * nx + x] - grid.psi[(y - 1) * nx + x]) * inv2dx;
        var v = -(grid.psi[y * nx + xp] - grid.psi[y * nx + xm]) * inv2dx;

        var dTdx = (grid.temp[y * nx + xp] - grid.temp[y * nx + xm]) * inv2dx;
        var dTdy = (grid.temp[(y + 1) * nx + x] - grid.temp[(y - 1) * nx + x]) * inv2dx;
        var lapT =
          (grid.temp[y * nx + xp] +
            grid.temp[y * nx + xm] +
            grid.temp[(y + 1) * nx + x] +
            grid.temp[(y - 1) * nx + x] -
            4.0 * grid.temp[i]) *
          invDx2;

        var dWdx = (grid.omega[y * nx + xp] - grid.omega[y * nx + xm]) * inv2dx;
        var dWdy = (grid.omega[(y + 1) * nx + x] - grid.omega[(y - 1) * nx + x]) * inv2dx;
        var lapW =
          (grid.omega[y * nx + xp] +
            grid.omega[y * nx + xm] +
            grid.omega[(y + 1) * nx + x] +
            grid.omega[(y - 1) * nx + x] -
            4.0 * grid.omega[i]) *
          invDx2;

        nextOmega[i] =
          grid.omega[i] +
          dt * (-u * dWdx - v * dWdy + grid.pr * lapW + grid.ra * grid.pr * dTdx);
        nextTemp[i] = Math.max(
          0,
          Math.min(1, grid.temp[i] + dt * (-u * dTdx - v * dTdy + lapT))
        );
      }
    }

    for (var bx = 0; bx < nx; bx++) {
      nextTemp[bx] = 0.0;
      nextTemp[(ny - 1) * nx + bx] = 1.0;
    }

    grid.omega = nextOmega;
    grid.temp = nextTemp;
  }

  function computeThermalStats(grid) {
    var ke = 0;
    var hasNaN = false;
    for (var i = 0; i < grid.omega.length; i++) {
      if (!isFinite(grid.omega[i]) || !isFinite(grid.temp[i])) {
        hasNaN = true;
        break;
      }
      ke += grid.omega[i] * grid.omega[i];
    }
    return { kineticEnergy: ke, hasNaN: hasNaN };
  }

  // --- Browser UI ---
  var state = {
    modalEl: null,
    grid: null,
    rafId: null
  };

  function renderConvection() {
    if (typeof document === "undefined" || !state.modalEl) return;
    var canvas = document.getElementById("rbc-canvas");
    if (!canvas) return;
    var ctx = canvas.getContext("2d");

    for (var s = 0; s < 3; s++) {
      stepConvection(state.grid, 0.00012);
    }

    var nx = state.grid.nx;
    var ny = state.grid.ny;
    var off = document.createElement("canvas");
    off.width = nx;
    off.height = ny;
    var offCtx = off.getContext("2d");
    var img = offCtx.createImageData(nx, ny);

    for (var i = 0; i < nx * ny; i++) {
      var t = state.grid.temp[i];
      img.data[i * 4] = Math.round(t * 255);
      img.data[i * 4 + 1] = Math.round(Math.sin(t * Math.PI) * 140);
      img.data[i * 4 + 2] = Math.round((1 - t) * 235);
      img.data[i * 4 + 3] = 255;
    }
    offCtx.putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(off, 0, 0, canvas.width, canvas.height);

    state.rafId = requestAnimationFrame(renderConvection);
  }

  function openModal() {
    if (typeof document === "undefined" || state.modalEl) return;
    state.grid = createConvectionGrid(64, 32, { ra: 4500, pr: 1.0 });

    var modal = document.createElement("div");
    modal.className = "rbc-modal";
    modal.innerHTML =
      '<div class="rbc-panel">' +
      '  <div class="rbc-header">' +
      '    <h2 class="rbc-title">2D Rayleigh-Benard Thermal Convection Lab</h2>' +
      '    <button class="rbc-close-btn" id="rbc-close-btn" aria-label="Close">x</button>' +
      "  </div>" +
      '  <div class="rbc-body">' +
      '    <canvas id="rbc-canvas" width="420" height="220"></canvas>' +
      '    <div class="rbc-controls">' +
      '      <div class="rbc-group">' +
      '        <div class="rbc-row"><span>Rayleigh (Ra)</span><span class="rbc-val" id="rbc-ra-val">4500</span></div>' +
      '        <input class="rbc-slider" id="rbc-ra" type="range" min="200" max="12000" step="200" value="4500">' +
      '        <div class="rbc-row"><span>Prandtl (Pr)</span><span class="rbc-val" id="rbc-pr-val">1.0</span></div>' +
      '        <input class="rbc-slider" id="rbc-pr" type="range" min="0.2" max="3.0" step="0.1" value="1.0">' +
      '        <button class="rbc-btn" id="rbc-reset-btn">Reset Cell</button>' +
      "      </div>" +
      "    </div>" +
      "  </div>" +
      '  <div class="rbc-stats"><span>Heated Bottom / Cooled Top</span><span>Boussinesq Advection-Diffusion</span></div>' +
      "</div>";

    document.body.appendChild(modal);
    state.modalEl = modal;

    document.getElementById("rbc-ra").addEventListener("input", function (e) {
      state.grid.ra = parseInt(e.target.value, 10);
      document.getElementById("rbc-ra-val").textContent = String(state.grid.ra);
    });
    document.getElementById("rbc-pr").addEventListener("input", function (e) {
      state.grid.pr = parseFloat(e.target.value);
      document.getElementById("rbc-pr-val").textContent = state.grid.pr.toFixed(1);
    });
    document.getElementById("rbc-reset-btn").addEventListener("click", function () {
      state.grid = createConvectionGrid(64, 32, { ra: state.grid.ra, pr: state.grid.pr });
    });
    document.getElementById("rbc-close-btn").addEventListener("click", closeModal);
    renderConvection();
  }

  function closeModal() {
    if (state.rafId) cancelAnimationFrame(state.rafId);
    if (state.modalEl && state.modalEl.parentNode) {
      state.modalEl.parentNode.removeChild(state.modalEl);
    }
    state.modalEl = null;
  }

  return {
    createConvectionGrid: createConvectionGrid,
    stepConvection: stepConvection,
    computeThermalStats: computeThermalStats,
    openModal: openModal,
    closeModal: closeModal
  };
});
