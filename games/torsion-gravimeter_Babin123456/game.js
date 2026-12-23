(function () {
  "use strict";

  const TARGETS = [
    [34, 62, 48], [72, 28, 60], [48, 78, 36], [65, 40, 74], [25, 55, 42],
    [80, 68, 56], [42, 30, 82], [58, 82, 46], [30, 70, 64], [74, 46, 52]
  ];
  const PRESETS = [
    { label: "Baseline", tol: 84 },
    { label: "Harmonic II", tol: 85 },
    { label: "Cross-Trim", tol: 85 },
    { label: "High Gain", tol: 86 },
    { label: "Damped Low", tol: 86 },
    { label: "Peak Load", tol: 87 },
    { label: "Fine Phase", tol: 87 },
    { label: "Resonant", tol: 88 },
    { label: "Narrow Band", tol: 88 },
    { label: "Master Spec", tol: 89 }
  ];

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");
  const hudStage = document.getElementById("hudStage");
  const hudPrec = document.getElementById("hudPrec");
  const hudStreak = document.getElementById("hudStreak");
  const hudScore = document.getElementById("hudScore");
  const statusBar = document.getElementById("statusBar");
  const ctrlA = document.getElementById("ctrlA");
  const ctrlB = document.getElementById("ctrlB");
  const ctrlC = document.getElementById("ctrlC");
  const valA = document.getElementById("valA");
  const valB = document.getElementById("valB");
  const valC = document.getElementById("valC");
  const btnVerify = document.getElementById("btnVerify");
  const btnNext = document.getElementById("btnNext");
  const btnReset = document.getElementById("btnReset");
  const btnAuto = document.getElementById("btnAuto");
  const btnPresetLow = document.getElementById("btnPresetLow");
  const btnPresetMid = document.getElementById("btnPresetMid");
  const btnPresetHigh = document.getElementById("btnPresetHigh");
  const runLog = document.getElementById("runLog");
  const btnHelp = document.getElementById("btnHelp");
  const btnCloseHelp = document.getElementById("btnCloseHelp");
  const helpModal = document.getElementById("helpModal");

  let stage = 0;
  let score = 0;
  let streak = 0;
  let attempts = 0;
  let bestPrecision = 0;
  let animPhase = 0;
  let animId = 0;
  let active = true;
  let resizeTimer = null;

  function errorDelta() {
    const t = TARGETS[stage];
    const ea = Math.abs(Number(ctrlA.value) - t[0]);
    const eb = Math.abs(Number(ctrlB.value) - t[1]);
    const ec = Math.abs(Number(ctrlC.value) - t[2]);
    return ea + eb + ec * 0.65;
  }

  function precision() {
    return Math.max(0, Math.min(100, Math.round(100 - errorDelta() * 0.92)));
  }

  function logEntry(text) {
    if (!runLog) return;
    const li = document.createElement("li");
    li.textContent = text;
    runLog.prepend(li);
    while (runLog.children.length > 14) runLog.removeChild(runLog.lastChild);
  }

  function drawGrid() {
    ctx.strokeStyle = "rgba(148, 163, 184, 0.08)";
    ctx.lineWidth = 1;
    for (let x = 40; x < canvas.width; x += 60) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, canvas.height); ctx.stroke();
    }
    for (let y = 40; y < canvas.height; y += 50) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(canvas.width, y); ctx.stroke();
    }
    ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
    ctx.beginPath(); ctx.moveTo(24, canvas.height / 2); ctx.lineTo(canvas.width - 24, canvas.height / 2); ctx.stroke();
  }

  function drawCurve(a, b, c, color, dashed) {
    ctx.strokeStyle = color;
    ctx.lineWidth = dashed ? 2.5 : 3.5;
    if (dashed) ctx.setLineDash([7, 5]);
    ctx.beginPath();
    const midY = canvas.height / 2;
    for (let x = 30; x <= canvas.width - 30; x += 8) {
      const u = (x - 30) / (canvas.width - 60);
      const damp = Math.exp(-u * ((100 - c) / 140));
      const y = midY + Math.sin(u * Math.PI * (1.5 + a / 34) + b / 15) * (58 + a * 0.72) * damp;
      if (x === 30) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function updateTelemetry() {
    const a = Number(ctrlA.value);
    const b = Number(ctrlB.value);
    const c = Number(ctrlC.value);
    const rms = Math.sqrt((a * a + b * b + c * c) / 3);
    const drift = Math.abs(a - b) * 0.42;
    const stability = Math.max(0, Math.min(100, Math.round(100 - drift)));
    const p = precision();
    if (p > bestPrecision) bestPrecision = p;

    const rmsEl = document.getElementById("telRms");
    const driftEl = document.getElementById("telDrift");
    const stabEl = document.getElementById("telStab");
    const bestEl = document.getElementById("telBest");
    const attEl = document.getElementById("telAtt");
    const deltaEl = document.getElementById("telDelta");
    if (rmsEl) rmsEl.textContent = rms.toFixed(1);
    if (driftEl) driftEl.textContent = drift.toFixed(1) + " deg";
    if (stabEl) stabEl.textContent = stability + "%";
    if (bestEl) bestEl.textContent = bestPrecision + "%";
    if (attEl) attEl.textContent = String(attempts);
    if (deltaEl) deltaEl.textContent = errorDelta().toFixed(1);
  }

  function render() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawGrid();
    const t = TARGETS[stage];
    drawCurve(t[0], t[1], t[2], "#10b981", true);
    drawCurve(Number(ctrlA.value), Number(ctrlB.value), Number(ctrlC.value), "#f59e0b", false);

    const markerX = 30 + ((animPhase * 42) % (canvas.width - 60));
    ctx.strokeStyle = "rgba(245, 158, 11, 0.22)";
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(markerX, 14); ctx.lineTo(markerX, canvas.height - 14); ctx.stroke();

    hudStage.textContent = (stage + 1) + " / 10";
    hudPrec.textContent = precision() + "%";
    hudStreak.textContent = String(streak);
    hudScore.textContent = String(score);
    updateTelemetry();
  }

  function sync() {
    valA.textContent = ctrlA.value + "%";
    valB.textContent = ctrlB.value + "%";
    valC.textContent = ctrlC.value + "%";
    render();
  }

  function applyPreset(a, b, c, label) {
    ctrlA.value = String(a);
    ctrlB.value = String(b);
    ctrlC.value = String(c);
    sync();
    statusBar.textContent = "Loaded " + label + " preset.";
  }

  function tick() {
    if (!active) return;
    animPhase += 0.04;
    render();
    animId = requestAnimationFrame(tick);
  }

  ctrlA.addEventListener("input", sync);
  ctrlB.addEventListener("input", sync);
  ctrlC.addEventListener("input", sync);
  btnPresetLow.addEventListener("click", function () { applyPreset(28, 32, 35, "Low"); });
  btnPresetMid.addEventListener("click", function () { applyPreset(52, 50, 50, "Mid"); });
  btnPresetHigh.addEventListener("click", function () { applyPreset(76, 72, 68, "High"); });

  btnVerify.addEventListener("click", function () {
    attempts++;
    const p = precision();
    if (p >= PRESETS[stage].tol) {
      streak++;
      score += 120 + p + streak * 10;
      btnNext.disabled = stage >= 9;
      statusBar.textContent = PRESETS[stage].label + " calibrated cleanly! Precision: " + p + "%.";
      logEntry("Stage " + (stage + 1) + " PASS (" + p + "%)");
    } else {
      streak = 0;
      statusBar.textContent = "Precision " + p + "% (need " + PRESETS[stage].tol + "%+). Adjust sliders.";
      logEntry("Stage " + (stage + 1) + " retry (" + p + "%)");
    }
    render();
  });

  btnNext.addEventListener("click", function () {
    if (stage < 9) { stage++; btnNext.disabled = true; render(); }
  });
  btnReset.addEventListener("click", function () {
    applyPreset(50, 50, 50, "Neutral");
  });
  btnAuto.addEventListener("click", function () {
    const t = TARGETS[stage];
    applyPreset(t[0], t[1], t[2], "Ideal Target");
  });
  btnHelp.addEventListener("click", function () { helpModal.classList.remove("hidden"); });
  btnCloseHelp.addEventListener("click", function () { helpModal.classList.add("hidden"); });

  window.addEventListener("keydown", function (e) {
    if (e.key === "Escape") helpModal.classList.add("hidden");
    else if (e.key === "ArrowLeft") { ctrlA.value = String(Math.max(10, Number(ctrlA.value) - 2)); sync(); }
    else if (e.key === "ArrowRight") { ctrlA.value = String(Math.min(100, Number(ctrlA.value) + 2)); sync(); }
    else if (e.key === "ArrowUp") { ctrlB.value = String(Math.min(100, Number(ctrlB.value) + 2)); sync(); }
    else if (e.key === "ArrowDown") { ctrlB.value = String(Math.max(10, Number(ctrlB.value) - 2)); sync(); }
    else if (e.key.toLowerCase() === "r") applyPreset(50, 50, 50, "Neutral");
    else if (e.key === "Enter" && helpModal.classList.contains("hidden")) btnVerify.click();
  });
  window.addEventListener("resize", function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(render, 120);
  });
  window.addEventListener("message", function (e) {
    if (e.data && e.data.type === "ARCADEVERSE_TEARDOWN") {
      active = false;
      cancelAnimationFrame(animId);
      clearTimeout(resizeTimer);
    }
  });

  sync();
  tick();
})();


/* Debounced Resize, AV_RESIZE & Teardown Coordinator (#4710: torsion-gravimeter) */
(function initResizeCoordinator_4710_torsion_gravimeter() {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  let rafId = 0;
  let timerId = 0;
  let destroyed = false;
  const observers = [];

  function clampDpr() {
    const raw = Number(window.devicePixelRatio || 1);
    if (!Number.isFinite(raw) || raw < 1) return 1;
    return Math.min(raw, 2);
  }

  function syncCanvases() {
    if (destroyed) return;
    const dpr = clampDpr();
    const list = document.querySelectorAll("canvas");
    for (let i = 0; i < list.length; i += 1) {
      const c = list[i];
      if (!c || typeof c.getBoundingClientRect !== "function") continue;
      const rect = c.getBoundingClientRect();
      const w = Math.round(rect.width || c.clientWidth || 0);
      const h = Math.round(rect.height || c.clientHeight || 0);
      if (w <= 0 || h <= 0) continue;
      const bw = Math.round(w * dpr);
      const bh = Math.round(h * dpr);
      if (c.width !== bw || c.height !== bh) {
        c.width = bw;
        c.height = bh;
      }
      const ctx = typeof c.getContext === "function" ? c.getContext("2d") : null;
      if (ctx && typeof ctx.setTransform === "function") {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    }
  }

  function scheduleSync() {
    if (destroyed) return;
    if (timerId) clearTimeout(timerId);
    timerId = window.setTimeout(function () {
      timerId = 0;
      if (rafId || destroyed) return;
      const raf = typeof requestAnimationFrame === "function" ? requestAnimationFrame : function (cb) { return setTimeout(cb, 16); };
      rafId = raf(function () { rafId = 0; syncCanvases(); });
    }, 50);
  }

  function onMessage(event) {
    const t = event && event.data && event.data.type;
    if (t === "AV_RESIZE") scheduleSync();
    else if (t === "ARCADEVERSE_TEARDOWN") teardown();
  }

  function teardown() {
    destroyed = true;
    if (timerId) clearTimeout(timerId);
    if (rafId) {
      if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(rafId);
      else clearTimeout(rafId);
      rafId = 0;
    }
    while (observers.length) {
      const ro = observers.pop();
      if (ro && typeof ro.disconnect === "function") ro.disconnect();
    }
    window.removeEventListener("resize", scheduleSync);
    window.removeEventListener("orientationchange", scheduleSync);
    window.removeEventListener("message", onMessage);
  }

  function init() {
    if (destroyed) return;
    syncCanvases();
    if (typeof ResizeObserver === "function") {
      document.querySelectorAll("canvas").forEach(function (c) {
        const ro = new ResizeObserver(scheduleSync);
        ro.observe(c.parentElement || c);
        observers.push(ro);
      });
    }
    window.addEventListener("resize", scheduleSync, { passive: true });
    window.addEventListener("orientationchange", scheduleSync);
    window.addEventListener("message", onMessage);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
