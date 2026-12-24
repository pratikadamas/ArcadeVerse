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


/* Dynamic prefers-reduced-motion Observer & Shake/Flash Governor (#4675: Cream Separator) */
(function initMotionSafety_4675() {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  const STORAGE_KEY = "av_reduced_motion_4675";
  const mq = typeof window.matchMedia === "function" ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
  let override = null;
  let lastFlashAt = 0;
  let btn = null;
  let destroyed = false;

  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === "true") override = true;
    else if (saved === "false") override = false;
  } catch (_) {}

  function isReduced() { return override !== null ? override : Boolean(mq && mq.matches); }
  function apply() {
    const r = isReduced();
    document.documentElement.classList.toggle("av-reduced-motion", r);
    if (btn) {
      btn.setAttribute("aria-pressed", r ? "true" : "false");
      btn.textContent = r ? "Motion: Reduced" : "Motion: Full";
    }
  }
  function capShake(amp, dur) {
    if (isReduced()) return { amplitude: 0, durationMs: 0 };
    return { amplitude: Math.min(Math.max(0, Number(amp || 0)), 12), durationMs: Math.min(Math.max(0, Number(dur || 0)), 450) };
  }
  function allowFlash() {
    if (isReduced()) return false;
    const now = Date.now();
    if (now - lastFlashAt < 334) return false;
    lastFlashAt = now;
    return true;
  }
  function toggle() {
    override = !isReduced();
    try { window.localStorage.setItem(STORAGE_KEY, override ? "true" : "false"); } catch (_) {}
    apply();
  }
  function onMessage(e) { if (e && e.data && e.data.type === "ARCADEVERSE_TEARDOWN") teardown(); }
  function teardown() {
    destroyed = true;
    if (mq && typeof mq.removeEventListener === "function") mq.removeEventListener("change", apply);
    window.removeEventListener("message", onMessage);
    if (btn && btn.parentNode) btn.parentNode.removeChild(btn);
  }
  function init() {
    if (destroyed) return;
    if (!document.getElementById("av-motion-btn-4675")) {
      btn = document.createElement("button");
      btn.id = "av-motion-btn-4675";
      btn.type = "button";
      btn.className = "av-motion-toggle-btn";
      btn.setAttribute("aria-label", "Toggle reduced motion for Cream Separator");
      btn.addEventListener("click", toggle);
      document.body.appendChild(btn);
      apply();
    }
    if (mq && typeof mq.addEventListener === "function") mq.addEventListener("change", apply);
    window.addEventListener("message", onMessage);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
  else init();
  window.__avMotionGovernor_4675 = { isReduced, capShake, allowFlash, toggle, teardown };
})();
