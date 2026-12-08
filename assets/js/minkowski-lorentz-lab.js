(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeMinkowskiLorentzLab = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  function lorentzGamma(beta) {
    var b = Math.max(-0.9999, Math.min(0.9999, beta));
    return 1.0 / Math.sqrt(1.0 - b * b);
  }

  /**
   * Apply 1+1D Lorentz transformation matrix Lambda(beta) to (ct, x).
   */
  function lorentzBoost(ct, x, beta) {
    var b = Math.max(-0.9999, Math.min(0.9999, beta));
    var g = lorentzGamma(b);
    return {
      ct: g * (ct - b * x),
      x: g * (x - b * ct),
      gamma: g
    };
  }

  /**
   * Compute Lorentz-invariant spacetime interval s^2 = ct^2 - x^2.
   */
  function spacetimeInterval(ct, x) {
    return ct * ct - x * x;
  }

  /**
   * Compute total proper time tau along a piecewise-linear worldline.
   * segments: Array of { dt, dx } in c = 1 units.
   */
  function computeTwinProperTime(segments) {
    var tau = 0;
    for (var i = 0; i < segments.length; i++) {
      var s2 = segments[i].dt * segments[i].dt - segments[i].dx * segments[i].dx;
      if (s2 > 0) tau += Math.sqrt(s2);
    }
    return tau;
  }

  // --- Browser UI ---
  var state = {
    modalEl: null,
    beta: 0.0,
    twinBeta: 0.6
  };

  function renderDiagram() {
    if (typeof document === "undefined") return;
    var canvas = document.getElementById("mll-canvas");
    if (!canvas) return;
    var ctx = canvas.getContext("2d");
    var w = canvas.width;
    var h = canvas.height;
    var cx = w * 0.5;
    var cy = h * 0.85;
    var scale = 28;

    ctx.clearRect(0, 0, w, h);

    function toPx(xVal, ctVal) {
      return [cx + xVal * scale, cy - ctVal * scale];
    }

    // 45-degree Light Cone (x = +/- ct)
    ctx.strokeStyle = "rgba(250, 204, 21, 0.45)";
    ctx.setLineDash([5, 4]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    var lcL = toPx(-10, 10);
    var lcR = toPx(10, 10);
    ctx.moveTo(cx, cy);
    ctx.lineTo(lcL[0], lcL[1]);
    ctx.moveTo(cx, cy);
    ctx.lineTo(lcR[0], lcR[1]);
    ctx.stroke();
    ctx.setLineDash([]);

    // Rest frame axes (ct, x)
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(20, cy);
    ctx.lineTo(w - 20, cy);
    ctx.moveTo(cx, h - 10);
    ctx.lineTo(cx, 15);
    ctx.stroke();

    // Boosted axes (ct', x')
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 2;
    ctx.beginPath();
    var ctAxisTop = lorentzBoost(9, 0, -state.beta);
    var pTop = toPx(ctAxisTop.x, ctAxisTop.ct);
    ctx.moveTo(cx, cy);
    ctx.lineTo(pTop[0], pTop[1]);

    var xAxisL = lorentzBoost(0, -6, -state.beta);
    var xAxisR = lorentzBoost(0, 6, -state.beta);
    var pXL = toPx(xAxisL.x, xAxisL.ct);
    var pXR = toPx(xAxisR.x, xAxisR.ct);
    ctx.moveTo(pXL[0], pXL[1]);
    ctx.lineTo(pXR[0], pXR[1]);
    ctx.stroke();

    // Twin Paradox worldline: stay-at-home (0,0)->(0,10) vs traveler (0,0)->(5*twinBeta,5)->(0,10)
    var turnT = 5.0;
    var turnX = turnT * state.twinBeta;
    var events = [
      { ct: 0, x: 0 },
      { ct: turnT, x: turnX },
      { ct: 10, x: 0 }
    ];
    var boosted = events.map(function (ev) {
      return lorentzBoost(ev.ct, ev.x, state.beta);
    });

    ctx.strokeStyle = "#f97316";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (var i = 0; i < boosted.length; i++) {
      var pt = toPx(boosted[i].x, boosted[i].ct);
      if (i === 0) ctx.moveTo(pt[0], pt[1]);
      else ctx.lineTo(pt[0], pt[1]);
    }
    ctx.stroke();

    var stayTau = computeTwinProperTime([{ dt: 10, dx: 0 }]);
    var travTau = computeTwinProperTime([
      { dt: turnT, dx: turnX },
      { dt: turnT, dx: -turnX }
    ]);
    var statsEl = document.getElementById("mll-stats-text");
    if (statsEl) {
      statsEl.textContent =
        "Home Tau: " +
        stayTau.toFixed(2) +
        " yr | Traveler Tau: " +
        travTau.toFixed(2) +
        " yr | Gamma: " +
        lorentzGamma(state.beta).toFixed(2);
    }
  }

  function openModal() {
    if (typeof document === "undefined" || state.modalEl) return;

    var modal = document.createElement("div");
    modal.className = "mll-modal";
    modal.innerHTML =
      '<div class="mll-panel">' +
      '  <div class="mll-header">' +
      '    <h2 class="mll-title">Minkowski Spacetime & Twin-Paradox Lab</h2>' +
      '    <button class="mll-close-btn" id="mll-close-btn" aria-label="Close">x</button>' +
      "  </div>" +
      '  <div class="mll-body">' +
      '    <canvas id="mll-canvas" width="420" height="320"></canvas>' +
      '    <div class="mll-controls">' +
      '      <div class="mll-group">' +
      '        <div class="mll-row"><span>Frame Boost (beta)</span><span class="mll-val" id="mll-b-val">0.00</span></div>' +
      '        <input class="mll-slider" id="mll-beta" type="range" min="-0.85" max="0.85" step="0.05" value="0">' +
      "      </div>" +
      '      <div class="mll-group">' +
      '        <div class="mll-row"><span>Twin Speed (beta)</span><span class="mll-val" id="mll-tb-val">0.60</span></div>' +
      '        <input class="mll-slider" id="mll-tbeta" type="range" min="0.1" max="0.9" step="0.05" value="0.6">' +
      "      </div>" +
      "    </div>" +
      "  </div>" +
      '  <div class="mll-stats"><span id="mll-stats-text">Ready</span><span>Yellow Dashed: 45-deg Light Cone</span></div>' +
      "</div>";

    document.body.appendChild(modal);
    state.modalEl = modal;

    document.getElementById("mll-beta").addEventListener("input", function (e) {
      state.beta = parseFloat(e.target.value);
      document.getElementById("mll-b-val").textContent = state.beta.toFixed(2);
      renderDiagram();
    });
    document.getElementById("mll-tbeta").addEventListener("input", function (e) {
      state.twinBeta = parseFloat(e.target.value);
      document.getElementById("mll-tb-val").textContent = state.twinBeta.toFixed(2);
      renderDiagram();
    });
    document.getElementById("mll-close-btn").addEventListener("click", closeModal);
    renderDiagram();
  }

  function closeModal() {
    if (state.modalEl && state.modalEl.parentNode) {
      state.modalEl.parentNode.removeChild(state.modalEl);
    }
    state.modalEl = null;
  }

  return {
    lorentzGamma: lorentzGamma,
    lorentzBoost: lorentzBoost,
    spacetimeInterval: spacetimeInterval,
    computeTwinProperTime: computeTwinProperTime,
    openModal: openModal,
    closeModal: closeModal
  };
});
