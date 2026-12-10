(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeEulerBeamBending = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  function solveLinearSystem(A, b) {
    var n = b.length;
    var M = A.map(function (row, i) {
      return row.slice().concat([b[i]]);
    });
    for (var col = 0; col < n; col++) {
      var maxRow = col;
      for (var r = col + 1; r < n; r++) {
        if (Math.abs(M[r][col]) > Math.abs(M[maxRow][col])) maxRow = r;
      }
      var tmp = M[col];
      M[col] = M[maxRow];
      M[maxRow] = tmp;

      var pivot = M[col][col];
      if (Math.abs(pivot) < 1e-14) continue;
      for (var c = col; c <= n; c++) M[col][c] /= pivot;
      for (var r2 = 0; r2 < n; r2++) {
        if (r2 === col) continue;
        var factor = M[r2][col];
        for (var c2 = col; c2 <= n; c2++) {
          M[r2][c2] -= factor * M[col][c2];
        }
      }
    }
    return M.map(function (row) {
      return row[n];
    });
  }

  /**
   * 4-DOF Cubic Hermite 1D Euler-Bernoulli Beam FEM solver.
   */
  function solveBeamFEM(opts) {
    var o = opts || {};
    var numEl = o.numElements || 12;
    var L = o.L || 2.0;
    var EI = o.EI || 1000.0;
    var support = o.supportType || "cantilever";
    var loads = o.loads || [{ nodeIdx: numEl, force: -100 }];

    var numNodes = numEl + 1;
    var ndof = numNodes * 2;
    var le = L / numEl;
    var le2 = le * le;
    var c = EI / (le * le * le);

    var ke = [
      [12 * c, 6 * le * c, -12 * c, 6 * le * c],
      [6 * le * c, 4 * le2 * c, -6 * le * c, 2 * le2 * c],
      [-12 * c, -6 * le * c, 12 * c, -6 * le * c],
      [6 * le * c, 2 * le2 * c, -6 * le * c, 4 * le2 * c]
    ];

    var K = [];
    for (var i = 0; i < ndof; i++) K.push(new Array(ndof).fill(0));
    var f = new Array(ndof).fill(0);

    for (var e = 0; e < numEl; e++) {
      var dofs = [2 * e, 2 * e + 1, 2 * (e + 1), 2 * (e + 1) + 1];
      for (var r = 0; r < 4; r++) {
        for (var col = 0; col < 4; col++) {
          K[dofs[r]][dofs[col]] += ke[r][col];
        }
      }
    }

    for (var ld = 0; ld < loads.length; ld++) {
      var nIdx = Math.max(0, Math.min(numEl, loads[ld].nodeIdx));
      f[2 * nIdx] += loads[ld].force;
    }

    var fixed = [];
    if (support === "simply-supported") {
      fixed.push(0, 2 * numEl);
    } else {
      fixed.push(0, 1);
    }

    for (var fx = 0; fx < fixed.length; fx++) {
      var d = fixed[fx];
      for (var k = 0; k < ndof; k++) {
        K[d][k] = 0;
        K[k][d] = 0;
      }
      K[d][d] = 1.0;
      f[d] = 0.0;
    }

    var u = solveLinearSystem(K, f);
    var deflections = [];
    var rotations = [];
    var xCoords = [];
    var maxDef = 0;
    for (var n = 0; n < numNodes; n++) {
      xCoords.push(n * le);
      deflections.push(u[2 * n]);
      rotations.push(u[2 * n + 1]);
      if (Math.abs(u[2 * n]) > maxDef) maxDef = Math.abs(u[2 * n]);
    }

    return {
      xCoords: xCoords,
      deflections: deflections,
      rotations: rotations,
      maxDeflection: maxDef
    };
  }

  // --- Browser UI ---
  var state = {
    modalEl: null,
    supportType: "cantilever",
    loadNode: 12,
    loadForce: -120
  };

  function renderBeam() {
    if (typeof document === "undefined") return;
    var canvas = document.getElementById("ebb-canvas");
    if (!canvas) return;
    var ctx = canvas.getContext("2d");
    var w = canvas.width;
    var h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    var res = solveBeamFEM({
      numElements: 12,
      L: 2.0,
      EI: 1000.0,
      supportType: state.supportType,
      loads: [{ nodeIdx: state.loadNode, force: state.loadForce }]
    });

    var pad = 36;
    var baseY = h * 0.42;
    var spanW = w - pad * 2;
    var scaleY = 140;

    // Neutral axis
    ctx.strokeStyle = "#334155";
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(pad, baseY);
    ctx.lineTo(w - pad, baseY);
    ctx.stroke();
    ctx.setLineDash([]);

    // Deflected beam
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (var i = 0; i < res.xCoords.length; i++) {
      var px = pad + (res.xCoords[i] / 2.0) * spanW;
      var py = baseY - res.deflections[i] * scaleY;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Load arrow
    var lx = pad + (state.loadNode / 12) * spanW;
    var ly = baseY - res.deflections[state.loadNode] * scaleY;
    ctx.strokeStyle = "#f59e0b";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(lx, ly - 32);
    ctx.lineTo(lx, ly - 4);
    ctx.stroke();

    var statsEl = document.getElementById("ebb-stats-text");
    if (statsEl) {
      statsEl.textContent = "Max Deflection: " + res.maxDeflection.toFixed(4) + " m";
    }
  }

  function openModal() {
    if (typeof document === "undefined" || state.modalEl) return;
    var modal = document.createElement("div");
    modal.className = "ebb-modal";
    modal.innerHTML =
      '<div class="ebb-panel">' +
      '  <div class="ebb-header">' +
      '    <h2 class="ebb-title">Euler-Bernoulli 1D Beam FEM Lab</h2>' +
      '    <button class="ebb-close-btn" id="ebb-close-btn" aria-label="Close">x</button>' +
      "  </div>" +
      '  <div class="ebb-body">' +
      '    <canvas id="ebb-canvas" width="440" height="240"></canvas>' +
      '    <div class="ebb-controls">' +
      '      <div class="ebb-group">' +
      '        <button class="ebb-btn ebb-active" data-sup="cantilever">Cantilever</button>' +
      '        <button class="ebb-btn" data-sup="simply-supported">Simply Supported</button>' +
      '        <div class="ebb-row"><span>Load Node</span><span class="ebb-val" id="ebb-n-val">12</span></div>' +
      '        <input class="ebb-slider" id="ebb-node" type="range" min="1" max="12" value="12">' +
      '        <div class="ebb-row"><span>Force (N)</span><span class="ebb-val" id="ebb-f-val">-120</span></div>' +
      '        <input class="ebb-slider" id="ebb-force" type="range" min="-250" max="-20" step="10" value="-120">' +
      "      </div>" +
      "    </div>" +
      "  </div>" +
      '  <div class="ebb-stats"><span id="ebb-stats-text">Ready</span><span>4-DOF Cubic Hermite FEM</span></div>' +
      "</div>";

    document.body.appendChild(modal);
    state.modalEl = modal;

    modal.querySelectorAll(".ebb-btn[data-sup]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        modal.querySelectorAll(".ebb-btn[data-sup]").forEach(function (b) {
          b.classList.remove("ebb-active");
        });
        btn.classList.add("ebb-active");
        state.supportType = btn.getAttribute("data-sup");
        renderBeam();
      });
    });

    document.getElementById("ebb-node").addEventListener("input", function (e) {
      state.loadNode = parseInt(e.target.value, 10);
      document.getElementById("ebb-n-val").textContent = String(state.loadNode);
      renderBeam();
    });
    document.getElementById("ebb-force").addEventListener("input", function (e) {
      state.loadForce = parseInt(e.target.value, 10);
      document.getElementById("ebb-f-val").textContent = String(state.loadForce);
      renderBeam();
    });
    document.getElementById("ebb-close-btn").addEventListener("click", closeModal);
    renderBeam();
  }

  function closeModal() {
    if (state.modalEl && state.modalEl.parentNode) {
      state.modalEl.parentNode.removeChild(state.modalEl);
    }
    state.modalEl = null;
  }

  return {
    solveBeamFEM: solveBeamFEM,
    openModal: openModal,
    closeModal: closeModal
  };
});
