(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ArcadeCatmullRomArcLength = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  function distAlpha(a, b, alpha) {
    var d = Math.hypot(b.x - a.x, b.y - a.y);
    return Math.max(1e-4, Math.pow(d, alpha));
  }

  function lerpPt(a, b, t) {
    return {
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t
    };
  }

  /**
   * Evaluate Catmull-Rom segment between p1 and p2 at u in [0, 1].
   * alpha: 0.0 (uniform), 0.5 (centripetal), 1.0 (chordal).
   */
  function evalCatmullRomSegment(p0, p1, p2, p3, u, alpha) {
    var a = typeof alpha === "number" ? alpha : 0.5;
    if (u <= 0) return { x: p1.x, y: p1.y };
    if (u >= 1) return { x: p2.x, y: p2.y };

    var t0 = 0;
    var t1 = t0 + distAlpha(p0, p1, a);
    var t2 = t1 + distAlpha(p1, p2, a);
    var t3 = t2 + distAlpha(p2, p3, a);
    var t = t1 + u * (t2 - t1);

    var A1 = lerpPt(p0, p1, (t - t0) / (t1 - t0));
    var A2 = lerpPt(p1, p2, (t - t1) / (t2 - t1));
    var A3 = lerpPt(p2, p3, (t - t2) / (t3 - t2));

    var B1 = lerpPt(A1, A2, (t - t0) / (t2 - t0));
    var B2 = lerpPt(A2, A3, (t - t1) / (t3 - t1));

    return lerpPt(B1, B2, (t - t1) / (t2 - t1));
  }

  function buildArcLengthTable(points, alpha, samplesPerSeg) {
    var steps = samplesPerSeg || 100;
    var lut = [];
    var totalLen = 0;
    var prev = null;

    for (var s = 1; s < points.length - 2; s++) {
      var p0 = points[s - 1];
      var p1 = points[s];
      var p2 = points[s + 1];
      var p3 = points[s + 2];
      var startI = s === 1 ? 0 : 1;
      for (var i = startI; i <= steps; i++) {
        var u = i / steps;
        var pt = evalCatmullRomSegment(p0, p1, p2, p3, u, alpha);
        if (prev) {
          totalLen += Math.hypot(pt.x - prev.x, pt.y - prev.y);
        }
        lut.push({ s: totalLen, x: pt.x, y: pt.y });
        prev = pt;
      }
    }
    return { lut: lut, totalLength: totalLen };
  }

  function sampleConstantSpeed(tableObj, numTicks) {
    var lut = tableObj.lut;
    var total = tableObj.totalLength;
    var count = Math.max(2, numTicks || 16);
    var ticks = [];

    for (var k = 0; k < count; k++) {
      var targetS = (k / (count - 1)) * total;
      var lo = 0;
      var hi = lut.length - 1;
      while (lo < hi - 1) {
        var mid = (lo + hi) >> 1;
        if (lut[mid].s < targetS) lo = mid;
        else hi = mid;
      }
      var a = lut[lo];
      var b = lut[hi];
      var span = b.s - a.s;
      var frac = span > 1e-9 ? (targetS - a.s) / span : 0;
      ticks.push({
        x: a.x + (b.x - a.x) * frac,
        y: a.y + (b.y - a.y) * frac,
        s: targetS
      });
    }
    return ticks;
  }

  // --- Browser UI ---
  var state = {
    modalEl: null,
    alpha: 0.5,
    dragIdx: -1,
    points: [
      { x: 40, y: 220 },
      { x: 100, y: 180 },
      { x: 200, y: 80 },
      { x: 215, y: 90 },
      { x: 320, y: 210 },
      { x: 400, y: 120 }
    ]
  };

  function renderSpline() {
    if (typeof document === "undefined") return;
    var canvas = document.getElementById("cra-canvas");
    if (!canvas) return;
    var ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    var tbl = buildArcLengthTable(state.points, state.alpha, 80);
    var ticks = sampleConstantSpeed(tbl, 22);

    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (var i = 0; i < tbl.lut.length; i++) {
      var p = tbl.lut[i];
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();

    // Constant-speed ticks
    ctx.fillStyle = "#f59e0b";
    for (var k = 0; k < ticks.length; k++) {
      ctx.beginPath();
      ctx.arc(ticks[k].x, ticks[k].y, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Control points
    ctx.fillStyle = "#22c55e";
    for (var c = 0; c < state.points.length; c++) {
      ctx.beginPath();
      ctx.arc(state.points[c].x, state.points[c].y, 6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function openModal() {
    if (typeof document === "undefined" || state.modalEl) return;
    var modal = document.createElement("div");
    modal.className = "cra-modal";
    modal.innerHTML =
      '<div class="cra-panel">' +
      '  <div class="cra-header">' +
      '    <h2 class="cra-title">Centripetal Catmull-Rom &amp; Arc-Length Sampler</h2>' +
      '    <button class="cra-close-btn" id="cra-close-btn" aria-label="Close">x</button>' +
      "  </div>" +
      '  <div class="cra-body">' +
      '    <canvas id="cra-canvas" width="440" height="280"></canvas>' +
      '    <div class="cra-controls">' +
      '      <div class="cra-group">' +
      '        <div class="cra-label">Parameterization (alpha)</div>' +
      '        <button class="cra-btn" data-a="0">Uniform (0.0)</button>' +
      '        <button class="cra-btn cra-active" data-a="0.5">Centripetal (0.5)</button>' +
      '        <button class="cra-btn" data-a="1">Chordal (1.0)</button>' +
      "      </div>" +
      "    </div>" +
      "  </div>" +
      '  <div class="cra-stats"><span>Drag green control points</span><span>Amber: Constant-Speed Ticks</span></div>' +
      "</div>";

    document.body.appendChild(modal);
    state.modalEl = modal;

    var canvas = document.getElementById("cra-canvas");
    canvas.addEventListener("mousedown", function (e) {
      var rect = canvas.getBoundingClientRect();
      var mx = ((e.clientX - rect.left) / rect.width) * canvas.width;
      var my = ((e.clientY - rect.top) / rect.height) * canvas.height;
      for (var i = 0; i < state.points.length; i++) {
        if (Math.hypot(state.points[i].x - mx, state.points[i].y - my) < 14) {
          state.dragIdx = i;
          break;
        }
      }
    });
    window.addEventListener("mousemove", function (e) {
      if (state.dragIdx === -1) return;
      var rect = canvas.getBoundingClientRect();
      state.points[state.dragIdx].x = ((e.clientX - rect.left) / rect.width) * canvas.width;
      state.points[state.dragIdx].y = ((e.clientY - rect.top) / rect.height) * canvas.height;
      renderSpline();
    });
    window.addEventListener("mouseup", function () {
      state.dragIdx = -1;
    });

    modal.querySelectorAll(".cra-btn[data-a]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        modal.querySelectorAll(".cra-btn[data-a]").forEach(function (b) {
          b.classList.remove("cra-active");
        });
        btn.classList.add("cra-active");
        state.alpha = parseFloat(btn.getAttribute("data-a"));
        renderSpline();
      });
    });
    document.getElementById("cra-close-btn").addEventListener("click", closeModal);
    renderSpline();
  }

  function closeModal() {
    if (state.modalEl && state.modalEl.parentNode) {
      state.modalEl.parentNode.removeChild(state.modalEl);
    }
    state.modalEl = null;
  }

  return {
    evalCatmullRomSegment: evalCatmullRomSegment,
    buildArcLengthTable: buildArcLengthTable,
    sampleConstantSpeed: sampleConstantSpeed,
    openModal: openModal,
    closeModal: closeModal
  };
});
