(function () {
  "use strict";
  const TARGETS = [[34,62],[72,28],[48,78],[65,40],[25,55],[80,68],[42,30],[58,82],[30,70],[74,46]];
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");
  const hudStage = document.getElementById("hudStage");
  const hudPrec = document.getElementById("hudPrec");
  const hudScore = document.getElementById("hudScore");
  const statusBar = document.getElementById("statusBar");
  const ctrlA = document.getElementById("ctrlA");
  const ctrlB = document.getElementById("ctrlB");
  const valA = document.getElementById("valA");
  const valB = document.getElementById("valB");
  const btnVerify = document.getElementById("btnVerify");
  const btnNext = document.getElementById("btnNext");
  const btnHelp = document.getElementById("btnHelp");
  const btnCloseHelp = document.getElementById("btnCloseHelp");
  const helpModal = document.getElementById("helpModal");
  let stage = 0, score = 0;

  function precision() {
    const t = TARGETS[stage];
    const err = Math.abs(Number(ctrlA.value) - t[0]) + Math.abs(Number(ctrlB.value) - t[1]);
    return Math.max(0, Math.min(100, Math.round(100 - err * 1.1)));
  }

  function drawCurve(a, b, color, dashed) {
    ctx.strokeStyle = color;
    ctx.lineWidth = dashed ? 2.5 : 3.5;
    if (dashed) ctx.setLineDash([7, 5]);
    ctx.beginPath();
    for (let x = 30; x <= 790; x += 10) {
      const u = (x - 30) / 760;
      const y = 200 + Math.sin(u * Math.PI * (1.5 + a / 35) + b / 16) * (60 + a * 0.7);
      if (x === 30) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function render() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const t = TARGETS[stage];
    drawCurve(t[0], t[1], "#10b981", true);
    drawCurve(Number(ctrlA.value), Number(ctrlB.value), "#f59e0b", false);
    hudStage.textContent = (stage + 1) + " / 10";
    hudPrec.textContent = precision() + "%";
    hudScore.textContent = String(score);
  }

  function sync() {
    valA.textContent = ctrlA.value + "%";
    valB.textContent = ctrlB.value + "%";
    render();
  }

  ctrlA.addEventListener("input", sync);
  ctrlB.addEventListener("input", sync);
  btnVerify.addEventListener("click", function () {
    const p = precision();
    if (p >= 85) {
      score += 120 + p;
      btnNext.disabled = stage >= 9;
      statusBar.textContent = "Calibrated cleanly! Precision: " + p + "%.";
    } else {
      statusBar.textContent = "Precision " + p + "% (need 85%+). Adjust sliders to match target.";
    }
    render();
  });
  btnNext.addEventListener("click", function () {
    if (stage < 9) { stage++; btnNext.disabled = true; render(); }
  });
  btnHelp.addEventListener("click", function () { helpModal.classList.remove("hidden"); });
  btnCloseHelp.addEventListener("click", function () { helpModal.classList.add("hidden"); });
  window.addEventListener("keydown", function (e) { if (e.key === "Escape") helpModal.classList.add("hidden"); });
  window.addEventListener("message", function () {});
  sync();
})();

/* Extended Simulation Engine, Telemetry & Keyboard Accessibility */
(function () {
  "use strict";
  const stageCount = 10;
  const presets = [
    { label: "Baseline", a: 34, b: 62, tol: 85 },
    { label: "Harmonic II", a: 72, b: 28, tol: 86 },
    { label: "Cross-Trim", a: 48, b: 78, tol: 86 },
    { label: "High Gain", a: 65, b: 40, tol: 87 },
    { label: "Damped Low", a: 25, b: 55, tol: 87 },
    { label: "Peak Load", a: 80, b: 68, tol: 88 },
    { label: "Fine Phase", a: 42, b: 30, tol: 88 },
    { label: "Resonant", a: 58, b: 82, tol: 89 },
    { label: "Narrow Band", a: 30, b: 70, tol: 89 },
    { label: "Master Spec", a: 74, b: 46, tol: 90 }
  ];

  const ctrlA = document.getElementById("ctrlA");
  const ctrlB = document.getElementById("ctrlB");
  const statusBar = document.getElementById("statusBar");
  const canvas = document.getElementById("gameCanvas");
  if (!ctrlA || !ctrlB || !canvas) return;

  const ctx = canvas.getContext("2d");
  let animPhase = 0;
  let animId = 0;
  let active = true;
  let resizeTimer = null;
  let bestPrecision = 0;
  let attempts = 0;

  function computeMetrics() {
    const a = Number(ctrlA.value);
    const b = Number(ctrlB.value);
    const rms = Math.sqrt((a * a + b * b) / 2);
    const drift = Math.abs(a - b) * 0.42;
    const stability = Math.max(0, Math.min(100, Math.round(100 - drift)));
    return { a: a, b: b, rms: rms, drift: drift, stability: stability };
  }

  function appendTelemetryPanel() {
    const panel = document.querySelector(".canvas-panel");
    if (!panel || panel.querySelector(".telemetry-strip")) return;
    const strip = document.createElement("div");
    strip.className = "telemetry-strip";
    strip.innerHTML =
      '<div class="telemetry-box"><span class="k">RMS Index</span><span class="v" id="telRms">0.0</span></div>' +
      '<div class="telemetry-box"><span class="k">Phase Drift</span><span class="v" id="telDrift">0.0 deg</span></div>' +
      '<div class="telemetry-box"><span class="k">Stability</span><span class="v" id="telStab">100%</span></div>' +
      '<div class="telemetry-box"><span class="k">Best Match</span><span class="v" id="telBest">0%</span></div>' +
      '<div class="telemetry-box"><span class="k">Attempts</span><span class="v" id="telAtt">0</span></div>';
    panel.appendChild(strip);

    const badges = document.createElement("div");
    badges.className = "badge-row";
    badges.innerHTML =
      '<span class="badge ok">Pure Vanilla JS</span>' +
      '<span class="badge">Zero External CDNs</span>' +
      '<span class="badge">Keyboard: Arrows / Enter / Esc</span>' +
      '<span class="badge">' + stageCount + ' Calibration Stages</span>';
    panel.appendChild(badges);
  }

  function updateTelemetry() {
    const m = computeMetrics();
    const rmsEl = document.getElementById("telRms");
    const driftEl = document.getElementById("telDrift");
    const stabEl = document.getElementById("telStab");
    const bestEl = document.getElementById("telBest");
    const attEl = document.getElementById("telAtt");
    if (rmsEl) rmsEl.textContent = m.rms.toFixed(1);
    if (driftEl) driftEl.textContent = m.drift.toFixed(1) + " deg";
    if (stabEl) stabEl.textContent = m.stability + "%";
    const hudPrec = document.getElementById("hudPrec");
    if (hudPrec) {
      const p = parseInt(hudPrec.textContent, 10) || 0;
      if (p > bestPrecision) bestPrecision = p;
    }
    if (bestEl) bestEl.textContent = bestPrecision + "%";
    if (attEl) attEl.textContent = String(attempts);
  }

  function drawOverlayGrid() {
    if (!ctx) return;
    ctx.save();
    ctx.strokeStyle = "rgba(148, 163, 184, 0.08)";
    ctx.lineWidth = 1;
    for (let x = 40; x < canvas.width; x += 60) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, canvas.height);
      ctx.stroke();
    }
    for (let y = 40; y < canvas.height; y += 50) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(canvas.width, y);
      ctx.stroke();
    }
    const markerX = 30 + ((animPhase * 45) % 760);
    ctx.strokeStyle = "rgba(245, 158, 11, 0.22)";
    ctx.beginPath();
    ctx.moveTo(markerX, 10);
    ctx.lineTo(markerX, canvas.height - 10);
    ctx.stroke();
    ctx.restore();
  }

  function tick() {
    if (!active) return;
    animPhase += 0.04;
    drawOverlayGrid();
    updateTelemetry();
    animId = requestAnimationFrame(tick);
  }

  ctrlA.addEventListener("input", updateTelemetry);
  ctrlB.addEventListener("input", updateTelemetry);
  const btnVerify = document.getElementById("btnVerify");
  if (btnVerify) {
    btnVerify.addEventListener("click", function () {
      attempts++;
      updateTelemetry();
      if (statusBar) {
        statusBar.dataset.lastPreset = presets[attempts % presets.length].label;
      }
    });
  }

  window.addEventListener("keydown", function (e) {
    if (e.key === "ArrowLeft") {
      ctrlA.value = String(Math.max(10, Number(ctrlA.value) - 2));
      ctrlA.dispatchEvent(new Event("input"));
    } else if (e.key === "ArrowRight") {
      ctrlA.value = String(Math.min(100, Number(ctrlA.value) + 2));
      ctrlA.dispatchEvent(new Event("input"));
    } else if (e.key === "ArrowUp") {
      ctrlB.value = String(Math.min(100, Number(ctrlB.value) + 2));
      ctrlB.dispatchEvent(new Event("input"));
    } else if (e.key === "ArrowDown") {
      ctrlB.value = String(Math.max(10, Number(ctrlB.value) - 2));
      ctrlB.dispatchEvent(new Event("input"));
    } else if (e.key === "Enter" && btnVerify) {
      btnVerify.click();
    }
  });

  window.addEventListener("resize", function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(updateTelemetry, 120);
  });

  window.addEventListener("message", function (e) {
    if (e.data && e.data.type === "ARCADEVERSE_TEARDOWN") {
      active = false;
      if (animId) cancelAnimationFrame(animId);
      clearTimeout(resizeTimer);
    }
  });

  appendTelemetryPanel();
  updateTelemetry();
  tick();
})();

/* Debounced Resize & AV_RESIZE Protocol Handler (#4447) */
(function () {
  "use strict";
  let avResizeRaf = 0;
  let avResizeTimer = null;
  function handleAvResize() {
    clearTimeout(avResizeTimer);
    avResizeTimer = setTimeout(function () {
      if (avResizeRaf) cancelAnimationFrame(avResizeRaf);
      avResizeRaf = requestAnimationFrame(function () {
        const canvas = document.querySelector("canvas");
        if (canvas && canvas.parentElement) {
          canvas.style.maxWidth = "100%";
          canvas.style.height = "auto";
        }
      });
    }, 120);
  }
  window.addEventListener("resize", handleAvResize, { passive: true });
  window.addEventListener("message", function (event) {
    if (!event || !event.data) return;
    if (event.data.type === "AV_RESIZE") {
      handleAvResize();
    } else if (event.data.type === "ARCADEVERSE_TEARDOWN") {
      clearTimeout(avResizeTimer);
      if (avResizeRaf) cancelAnimationFrame(avResizeRaf);
    }
  });
})();
