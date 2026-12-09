(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeKelvinHelmholtzNS = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  function createFluidGrid(nx, ny) {
    var w = nx || 64;
    var h = ny || 64;
    return {
      nx: w,
      ny: h,
      dx: 1.0 / w,
      omega: new Float64Array(w * h),
      psi: new Float64Array(w * h)
    };
  }

  function initShearLayer(grid) {
    var nx = grid.nx;
    var ny = grid.ny;
    for (var y = 0; y < ny; y++) {
      var nyNorm = y / ny;
      var baseOmega =
        Math.exp(-Math.pow((nyNorm - 0.25) / 0.04, 2)) * 12.0 -
        Math.exp(-Math.pow((nyNorm - 0.75) / 0.04, 2)) * 12.0;
      for (var x = 0; x < nx; x++) {
        var nxNorm = x / nx;
        var pert = 0.8 * Math.sin(4.0 * Math.PI * nxNorm);
        grid.omega[y * nx + x] = baseOmega + pert * Math.exp(-Math.pow((nyNorm - 0.25) / 0.06, 2));
        grid.psi[y * nx + x] = 0;
      }
    }
  }

  function idx(x, y, nx, ny) {
    var wx = ((x % nx) + nx) % nx;
    var wy = ((y % ny) + ny) % ny;
    return wy * nx + wx;
  }

  /**
   * Solve Poisson equation: laplacian(psi) = -omega on periodic grid via SOR.
   */
  function solvePoissonSOR(omega, psi, nx, ny, dx, iterations, sorFactor) {
    var iters = iterations || 24;
    var wSor = sorFactor || 1.65;
    var dx2 = dx * dx;
    for (var it = 0; it < iters; it++) {
      for (var y = 0; y < ny; y++) {
        var ym = (y - 1 + ny) % ny;
        var yp = (y + 1) % ny;
        for (var x = 0; x < nx; x++) {
          var xm = (x - 1 + nx) % nx;
          var xp = (x + 1) % nx;
          var i = y * nx + x;
          var rhs =
            0.25 *
            (psi[y * nx + xp] +
              psi[y * nx + xm] +
              psi[yp * nx + x] +
              psi[ym * nx + x] +
              dx2 * omega[i]);
          psi[i] = psi[i] + wSor * (rhs - psi[i]);
        }
      }
    }
  }

  /**
   * Arakawa (1966) enstrophy- and energy-conserving 2D Jacobian J(psi, omega).
   */
  function arakawaJacobian(psi, omega, nx, ny, dx) {
    var out = new Float64Array(nx * ny);
    var inv12dx2 = 1.0 / (12.0 * dx * dx);

    for (var y = 0; y < ny; y++) {
      var ym = (y - 1 + ny) % ny;
      var yp = (y + 1) % ny;
      for (var x = 0; x < nx; x++) {
        var xm = (x - 1 + nx) % nx;
        var xp = (x + 1) % nx;

        var iE = y * nx + xp;
        var iW = y * nx + xm;
        var iN = yp * nx + x;
        var iS = ym * nx + x;
        var iNE = yp * nx + xp;
        var iNW = yp * nx + xm;
        var iSE = ym * nx + xp;
        var iSW = ym * nx + xm;

        var j1 =
          (psi[iE] - psi[iW]) * (omega[iN] - omega[iS]) -
          (psi[iN] - psi[iS]) * (omega[iE] - omega[iW]);

        var j2 =
          psi[iE] * (omega[iNE] - omega[iSE]) -
          psi[iW] * (omega[iNW] - omega[iSW]) -
          psi[iN] * (omega[iNE] - omega[iNW]) +
          psi[iS] * (omega[iSE] - omega[iSW]);

        var j3 =
          omega[iN] * (psi[iNE] - psi[iNW]) -
          omega[iS] * (psi[iSE] - psi[iSW]) -
          omega[iE] * (psi[iNE] - psi[iSE]) +
          omega[iW] * (psi[iNW] - psi[iSW]);

        out[y * nx + x] = (j1 + j2 + j3) * inv12dx2;
      }
    }
    return out;
  }

  function computeRhs(omega, psi, nx, ny, dx, nu, sorIters) {
    solvePoissonSOR(omega, psi, nx, ny, dx, sorIters, 1.65);
    var jac = arakawaJacobian(psi, omega, nx, ny, dx);
    var rhs = new Float64Array(nx * ny);
    var invDx2 = 1.0 / (dx * dx);

    for (var y = 0; y < ny; y++) {
      var ym = (y - 1 + ny) % ny;
      var yp = (y + 1) % ny;
      for (var x = 0; x < nx; x++) {
        var xm = (x - 1 + nx) % nx;
        var xp = (x + 1) % nx;
        var i = y * nx + x;
        var lap =
          (omega[y * nx + xp] +
            omega[y * nx + xm] +
            omega[yp * nx + x] +
            omega[ym * nx + x] -
            4.0 * omega[i]) *
          invDx2;
        rhs[i] = -jac[i] + nu * lap;
      }
    }
    return rhs;
  }

  /**
   * Advance vorticity-streamfunction Navier-Stokes by dt using RK2.
   */
  function stepNavierStokes(grid, dt, nu, sorIters) {
    var nx = grid.nx;
    var ny = grid.ny;
    var n = nx * ny;
    var visc = typeof nu === "number" ? nu : 0.0;
    var iters = sorIters || 24;

    var k1 = computeRhs(grid.omega, grid.psi, nx, ny, grid.dx, visc, iters);
    var midOmega = new Float64Array(n);
    for (var i = 0; i < n; i++) {
      midOmega[i] = grid.omega[i] + 0.5 * dt * k1[i];
    }

    var k2 = computeRhs(midOmega, grid.psi, nx, ny, grid.dx, visc, iters);
    for (var j = 0; j < n; j++) {
      grid.omega[j] = grid.omega[j] + dt * k2[j];
    }
  }

  function computeDiagnostics(grid) {
    var area = grid.dx * grid.dx;
    var circ = 0;
    var ens = 0;
    for (var i = 0; i < grid.omega.length; i++) {
      var w = grid.omega[i];
      circ += w * area;
      ens += 0.5 * w * w * area;
    }
    return { circulation: circ, enstrophy: ens };
  }

  // --- Browser UI ---
  var state = {
    modalEl: null,
    grid: null,
    reynolds: 1500,
    rafId: null
  };

  function renderFluid() {
    if (typeof document === "undefined" || !state.modalEl) return;
    var canvas = document.getElementById("khn-canvas");
    if (!canvas) return;
    var ctx = canvas.getContext("2d");
    var nu = 1.0 / Math.max(50, state.reynolds);
    stepNavierStokes(state.grid, 0.0025, nu, 16);

    var nx = state.grid.nx;
    var ny = state.grid.ny;
    var off = document.createElement("canvas");
    off.width = nx;
    off.height = ny;
    var offCtx = off.getContext("2d");
    var img = offCtx.createImageData(nx, ny);

    for (var i = 0; i < nx * ny; i++) {
      var w = state.grid.omega[i];
      var norm = Math.max(-1, Math.min(1, w / 12.0));
      var r = norm > 0 ? Math.round(norm * 255) : 10;
      var g = Math.round((1.0 - Math.abs(norm)) * 40 + Math.abs(norm) * 140);
      var b = norm < 0 ? Math.round(-norm * 255) : 30;
      img.data[i * 4] = r;
      img.data[i * 4 + 1] = g;
      img.data[i * 4 + 2] = b;
      img.data[i * 4 + 3] = 255;
    }
    offCtx.putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(off, 0, 0, canvas.width, canvas.height);

    var diag = computeDiagnostics(state.grid);
    var statsEl = document.getElementById("khn-stats-text");
    if (statsEl) {
      statsEl.textContent =
        "Enstrophy: " +
        diag.enstrophy.toFixed(4) +
        " | Circulation: " +
        diag.circulation.toFixed(4);
    }
    state.rafId = requestAnimationFrame(renderFluid);
  }

  function openModal() {
    if (typeof document === "undefined" || state.modalEl) return;
    state.grid = createFluidGrid(64, 64);
    initShearLayer(state.grid);

    var modal = document.createElement("div");
    modal.className = "khn-modal";
    modal.innerHTML =
      '<div class="khn-panel">' +
      '  <div class="khn-header">' +
      '    <h2 class="khn-title">2D Vorticity-Streamfunction Navier-Stokes</h2>' +
      '    <button class="khn-close-btn" id="khn-close-btn" aria-label="Close">x</button>' +
      "  </div>" +
      '  <div class="khn-body">' +
      '    <canvas id="khn-canvas" width="360" height="360"></canvas>' +
      '    <div class="khn-controls">' +
      '      <div class="khn-group">' +
      '        <div class="khn-row"><span>Reynolds Number</span><span class="khn-val" id="khn-re-val">1500</span></div>' +
      '        <input class="khn-slider" id="khn-re" type="range" min="100" max="5000" step="100" value="1500">' +
      '        <button class="khn-btn" id="khn-reset-btn">Reset Shear Layer</button>' +
      "      </div>" +
      "    </div>" +
      "  </div>" +
      '  <div class="khn-stats"><span id="khn-stats-text">Ready</span><span>Arakawa Jacobian + SOR Poisson</span></div>' +
      "</div>";

    document.body.appendChild(modal);
    state.modalEl = modal;

    document.getElementById("khn-re").addEventListener("input", function (e) {
      state.reynolds = parseInt(e.target.value, 10);
      document.getElementById("khn-re-val").textContent = String(state.reynolds);
    });
    document.getElementById("khn-reset-btn").addEventListener("click", function () {
      initShearLayer(state.grid);
    });
    document.getElementById("khn-close-btn").addEventListener("click", closeModal);
    renderFluid();
  }

  function closeModal() {
    if (state.rafId) cancelAnimationFrame(state.rafId);
    if (state.modalEl && state.modalEl.parentNode) {
      state.modalEl.parentNode.removeChild(state.modalEl);
    }
    state.modalEl = null;
  }

  return {
    createFluidGrid: createFluidGrid,
    initShearLayer: initShearLayer,
    solvePoissonSOR: solvePoissonSOR,
    arakawaJacobian: arakawaJacobian,
    stepNavierStokes: stepNavierStokes,
    computeDiagnostics: computeDiagnostics,
    openModal: openModal,
    closeModal: closeModal
  };
});
