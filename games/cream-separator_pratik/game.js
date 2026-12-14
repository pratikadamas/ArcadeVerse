(function () {
  "use strict";

  var SHIFTS = 12;

  var state = {
    shift: 1,
    score: 0,
    rpm: 6800,
    feed: 45,
    angle: 0
  };

  function computeMetrics() {
    var inCritical = state.rpm >= 4200 && state.rpm <= 4800;
    var stokes = (state.rpm / 7000) * (50 / Math.max(15, state.feed));
    var purity = Math.max(20, Math.min(99, Math.round(stokes * 88)));
    if (inCritical) purity = Math.max(20, purity - 25);
    return { inCritical: inCritical, purity: purity };
  }

  function drawRotor() {
    var canvas = document.getElementById("cs-canvas");
    var ctx = canvas.getContext("2d");
    var w = canvas.width;
    var h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    var m = computeMetrics();
    state.angle += (state.rpm / 6000) * 0.25;
    var cx = w * 0.5 + (m.inCritical ? Math.sin(state.angle * 5) * 4 : 0);
    var cy = h * 0.5;

    ctx.strokeStyle = m.inCritical ? "#ef4444" : "#38bdf8";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, 92, 0, Math.PI * 2);
    ctx.stroke();

    // Disc stack vanes
    for (var i = 0; i < 6; i++) {
      var a = state.angle + (i * Math.PI) / 3;
      ctx.strokeStyle = "#facc15";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * 78, cy + Math.sin(a) * 78);
      ctx.stroke();
    }

    document.getElementById("cs-shift").textContent = "Shift " + state.shift + " / " + SHIFTS;
    document.getElementById("cs-score").textContent = "Score: " + state.score;
    document.getElementById("cs-rpm-val").textContent = String(state.rpm);
    document.getElementById("cs-feed-val").textContent = String(state.feed);
    document.getElementById("cs-vib-val").textContent = m.inCritical ? "CRITICAL RESONANCE" : "LOW";
    document.getElementById("cs-pur-val").textContent = m.purity + "%";

    requestAnimationFrame(drawRotor);
  }

  function skimBatch() {
    var m = computeMetrics();
    var statusEl = document.getElementById("cs-status");
    if (m.inCritical) {
      statusEl.textContent = "Trip fault! Exit 4200-4800 RPM resonance band first.";
      return;
    }
    if (m.purity < 88) {
      statusEl.textContent = "Purity too low (" + m.purity + "%). Raise RPM or lower Feed Rate.";
      return;
    }
    state.score += m.purity * 2;
    state.shift = (state.shift % SHIFTS) + 1;
    statusEl.textContent = "Batch skimmed at " + m.purity + "% purity! Next shift ready.";
  }

  function init() {
    document.getElementById("cs-rpm").addEventListener("input", function (e) {
      state.rpm = parseInt(e.target.value, 10);
    });
    document.getElementById("cs-feed").addEventListener("input", function (e) {
      state.feed = parseInt(e.target.value, 10);
    });
    document.getElementById("cs-skim-btn").addEventListener("click", skimBatch);

    var modal = document.getElementById("cs-help-modal");
    document.getElementById("cs-help-btn").addEventListener("click", function () {
      modal.hidden = false;
    });
    document.getElementById("cs-close-help").addEventListener("click", function () {
      modal.hidden = true;
    });

    drawRotor();
  }

  init();
})();
