(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeElastodynamicPSWaves = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  function createElasticGrid(nx, nz, opts) {
    var w = nx || 80;
    var h = nz || 80;
    var options = opts || {};
    var n = w * h;
    return {
      nx: w,
      nz: h,
      dx: options.dx || 1.0,
      rho: options.rho || 1.0,
      lambda: typeof options.lambda === "number" ? options.lambda : 2.0,
      mu: typeof options.mu === "number" ? options.mu : 1.0,
      vx: new Float64Array(n),
      vz: new Float64Array(n),
      sxx: new Float64Array(n),
      szz: new Float64Array(n),
      sxz: new Float64Array(n)
    };
  }

  function getWaveVelocities(grid) {
    var vp = Math.sqrt((grid.lambda + 2.0 * grid.mu) / grid.rho);
    var vs = Math.sqrt(grid.mu / grid.rho);
    return { vp: vp, vs: vs };
  }

  function triggerFaultSlip(grid, cx, cz, strength) {
    var amp = strength || 1.0;
    var nx = grid.nx;
    var nz = grid.nz;
    for (var z = Math.max(1, cz - 3); z <= Math.min(nz - 2, cz + 3); z++) {
      for (var x = Math.max(1, cx - 3); x <= Math.min(nx - 2, cx + 3); x++) {
        var r2 = (x - cx) * (x - cx) + (z - cz) * (z - cz);
        var w = Math.exp(-r2 / 2.5) * amp;
        var i = z * nx + x;
        grid.sxx[i] += w;
        grid.szz[i] += w;
        grid.sxz[i] += w * 0.9;
      }
    }
  }

  function stepElasticGrid(grid, dt) {
    var nx = grid.nx;
    var nz = grid.nz;
    var invDx = 1.0 / grid.dx;
    var dtRho = dt / grid.rho;
    var lam = grid.lambda;
    var mu = grid.mu;
    var lam2mu = lam + 2.0 * mu;

    // 1. Update velocities
    for (var z = 1; z < nz - 1; z++) {
      for (var x = 1; x < nx - 1; x++) {
        var i = z * nx + x;
        var dsxxDx = (grid.sxx[i + 1] - grid.sxx[i]) * invDx;
        var dsxzDz = (grid.sxz[i] - grid.sxz[i - nx]) * invDx;
        grid.vx[i] += dtRho * (dsxxDx + dsxzDz);

        var dsxzDx = (grid.sxz[i] - grid.sxz[i - 1]) * invDx;
        var dszzDz = (grid.szz[i + nx] - grid.szz[i]) * invDx;
        grid.vz[i] += dtRho * (dsxzDx + dszzDz);
      }
    }

    // 2. Update stresses
    for (var z2 = 1; z2 < nz - 1; z2++) {
      for (var x2 = 1; x2 < nx - 1; x2++) {
        var j = z2 * nx + x2;
        var dvxDx = (grid.vx[j] - grid.vx[j - 1]) * invDx;
        var dvzDz = (grid.vz[j] - grid.vz[j - nx]) * invDx;
        grid.sxx[j] += dt * (lam2mu * dvxDx + lam * dvzDz);
        grid.szz[j] += dt * (lam * dvxDx + lam2mu * dvzDz);

        var dvxDz = (grid.vx[j + nx] - grid.vx[j]) * invDx;
        var dvzDx = (grid.vz[j + 1] - grid.vz[j]) * invDx;
        grid.sxz[j] += dt * mu * (dvxDz + dvzDx);
      }
    }
  }

  function computeDivergenceAndCurl(grid) {
    var nx = grid.nx;
    var nz = grid.nz;
    var invDx = 1.0 / grid.dx;
    var div = new Float64Array(nx * nz);
    var curl = new Float64Array(nx * nz);

    for (var z = 1; z < nz - 1; z++) {
      for (var x = 1; x < nx - 1; x++) {
        var i = z * nx + x;
        var dvxDx = (grid.vx[i] - grid.vx[i - 1]) * invDx;
        var dvzDz = (grid.vz[i] - grid.vz[i - nx]) * invDx;
        var dvzDx = (grid.vz[i + 1] - grid.vz[i]) * invDx;
        var dvxDz = (grid.vx[i + nx] - grid.vx[i]) * invDx;
        div[i] = dvxDx + dvzDz;
        curl[i] = dvzDx - dvxDz;
      }
    }
    return { div: div, curl: curl };
  }

  // --- Browser UI ---
  var state = {
    modalEl: null,
    grid: null,
    rafId: null
  };

  function renderWaves() {
    if (typeof document === "undefined" || !state.modalEl) return;
    var canvas = document.getElementById("epw-canvas");
    if (!canvas) return;
    var ctx = canvas.getContext("2d");

    for (var s = 0; s < 2; s++) {
      stepElasticGrid(state.grid, 0.2);
    }

    var nx = state.grid.nx;
    var nz = state.grid.nz;
    var dc = computeDivergenceAndCurl(state.grid);

    var off = document.createElement("canvas");
    off.width = nx;
    off.height = nz;
    var offCtx = off.getContext("2d");
    var img = offCtx.createImageData(nx, nz);

    for (var i = 0; i < nx * nz; i++) {
      var pVal = Math.min(255, Math.round(Math.abs(dc.div[i]) * 700));
      var sVal = Math.min(255, Math.round(Math.abs(dc.curl[i]) * 700));
      img.data[i * 4] = sVal;
      img.data[i * 4 + 1] = Math.min(255, Math.round((pVal + sVal) * 0.55));
      img.data[i * 4 + 2] = pVal;
      img.data[i * 4 + 3] = 255;
    }
    offCtx.putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(off, 0, 0, canvas.width, canvas.height);

    state.rafId = requestAnimationFrame(renderWaves);
  }

  function openModal() {
    if (typeof document === "undefined" || state.modalEl) return;
    state.grid = createElasticGrid(80, 80, { lambda: 2.0, mu: 1.0 });
    triggerFaultSlip(state.grid, 40, 40, 1.5);

    var modal = document.createElement("div");
    modal.className = "epw-modal";
    modal.innerHTML =
      '<div class="epw-panel">' +
      '  <div class="epw-header">' +
      '    <h2 class="epw-title">2D Elastodynamic P/S-Wave Fault Rupture</h2>' +
      '    <button class="epw-close-btn" id="epw-close-btn" aria-label="Close">x</button>' +
      "  </div>" +
      '  <div class="epw-body">' +
      '    <canvas id="epw-canvas" width="360" height="360"></canvas>' +
      '    <div class="epw-controls">' +
      '      <div class="epw-group">' +
      '        <div class="epw-row"><span>Lame Lambda</span><span class="epw-val" id="epw-lam-val">2.0</span></div>' +
      '        <input class="epw-slider" id="epw-lam" type="range" min="0.5" max="4.0" step="0.1" value="2.0">' +
      '        <button class="epw-btn" id="epw-slip-btn">Trigger Center Slip</button>' +
      "      </div>" +
      "    </div>" +
      "  </div>" +
      '  <div class="epw-stats"><span>Blue: P-Wave (Div) | Red/Gold: S-Wave (Curl)</span><span>Click canvas to trigger slip</span></div>' +
      "</div>";

    document.body.appendChild(modal);
    state.modalEl = modal;

    var canvas = document.getElementById("epw-canvas");
    canvas.addEventListener("click", function (e) {
      var rect = canvas.getBoundingClientRect();
      var cx = Math.floor(((e.clientX - rect.left) / rect.width) * state.grid.nx);
      var cz = Math.floor(((e.clientY - rect.top) / rect.height) * state.grid.nz);
      triggerFaultSlip(state.grid, cx, cz, 1.5);
    });

    document.getElementById("epw-lam").addEventListener("input", function (e) {
      state.grid.lambda = parseFloat(e.target.value);
      document.getElementById("epw-lam-val").textContent = state.grid.lambda.toFixed(1);
    });
    document.getElementById("epw-slip-btn").addEventListener("click", function () {
      triggerFaultSlip(state.grid, 40, 40, 1.5);
    });
    document.getElementById("epw-close-btn").addEventListener("click", closeModal);
    renderWaves();
  }

  function closeModal() {
    if (state.rafId) cancelAnimationFrame(state.rafId);
    if (state.modalEl && state.modalEl.parentNode) {
      state.modalEl.parentNode.removeChild(state.modalEl);
    }
    state.modalEl = null;
  }

  return {
    createElasticGrid: createElasticGrid,
    getWaveVelocities: getWaveVelocities,
    triggerFaultSlip: triggerFaultSlip,
    stepElasticGrid: stepElasticGrid,
    computeDivergenceAndCurl: computeDivergenceAndCurl,
    openModal: openModal,
    closeModal: closeModal
  };
});
