(function () {
  "use strict";

  var PLATES = [
    { name: "Fern Frond", target: 90 },
    { name: "Ginkgo Leaf", target: 110 },
    { name: "Seaweed Specimen", target: 130 },
    { name: "Gear Blueprint", target: 100 },
    { name: "Poppy Pod", target: 140 },
    { name: "Feather Quill", target: 95 },
    { name: "Archival Compass", target: 120 },
    { name: "Pine Needle", target: 150 },
    { name: "Dandelion Seed", target: 85 },
    { name: "Truss Schematic", target: 160 },
    { name: "Oak Leaf", target: 125 },
    { name: "Astrolabe Plate", target: 170 }
  ];

  var state = {
    plateIdx: 0,
    score: 0,
    dose: 0,
    exposing: false,
    t: 0
  };

  function getUvFactor() {
    return 0.55 + 0.45 * Math.sin(state.t * 0.04);
  }

  function updateUI() {
    var pl = PLATES[state.plateIdx];
    var uv = Math.round(getUvFactor() * 100);
    document.getElementById("cp-plate").textContent =
      "Plate " + (state.plateIdx + 1) + " / " + PLATES.length;
    document.getElementById("cp-score").textContent = "Score: " + state.score;
    document.getElementById("cp-plate-name").textContent = "Plate: " + pl.name;
    document.getElementById("cp-uv").textContent = uv + "%";
    document.getElementById("cp-dose").textContent = String(Math.round(state.dose));
    document.getElementById("cp-target").textContent = String(pl.target);
    document.getElementById("cp-bar").style.width =
      Math.min(100, (state.dose / pl.target) * 100) + "%";
  }

  function washPrint() {
    state.exposing = false;
    var pl = PLATES[state.plateIdx];
    var err = Math.abs(state.dose - pl.target);
    var statusEl = document.getElementById("cp-status");
    if (err <= 15) {
      state.score += Math.max(50, Math.round(200 - err * 8));
      statusEl.textContent = "Crisp Prussian-blue print oxidized! Next plate loaded.";
      state.plateIdx = (state.plateIdx + 1) % PLATES.length;
      state.dose = 0;
    } else {
      statusEl.textContent =
        state.dose < pl.target ? "Underexposed! Resetting plate." : "Overexposed! Resetting plate.";
      state.dose = 0;
    }
    updateUI();
  }

  function drawPrint() {
    state.t++;
    var pl = PLATES[state.plateIdx];
    if (state.exposing) {
      state.dose += getUvFactor() * 0.85;
    }

    var canvas = document.getElementById("cp-canvas");
    var ctx = canvas.getContext("2d");
    var w = canvas.width;
    var h = canvas.height;

    var ratio = Math.min(1.2, state.dose / pl.target);
    var blue = Math.round(40 + ratio * 155);
    ctx.fillStyle = "rgb(12," + Math.round(blue * 0.45) + "," + blue + ")";
    ctx.fillRect(0, 0, w, h);

    // Botanical/Stencil silhouette
    ctx.strokeStyle = "rgba(240, 249, 255, 0.9)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(w * 0.5, h * 0.85);
    ctx.quadraticCurveTo(w * 0.48, h * 0.45, w * 0.52, h * 0.15);
    for (var k = 0; k < 7; k++) {
      var y = h * (0.25 + k * 0.08);
      var span = 24 + k * 8;
      ctx.moveTo(w * 0.5, y);
      ctx.lineTo(w * 0.5 - span, y - 14);
      ctx.moveTo(w * 0.5, y);
      ctx.lineTo(w * 0.5 + span, y - 14);
    }
    ctx.stroke();

    updateUI();
    requestAnimationFrame(drawPrint);
  }

  function init() {
    document.getElementById("cp-expose-btn").addEventListener("click", function () {
      state.exposing = !state.exposing;
    });
    document.getElementById("cp-wash-btn").addEventListener("click", washPrint);

    var modal = document.getElementById("cp-help-modal");
    document.getElementById("cp-help-btn").addEventListener("click", function () {
      modal.hidden = false;
    });
    document.getElementById("cp-close-help").addEventListener("click", function () {
      modal.hidden = true;
    });

    window.addEventListener("keydown", function (e) {
      if (e.key === " ") {
        e.preventDefault();
        state.exposing = !state.exposing;
      }
    });

    drawPrint();
  }

  init();
})();


/* Dynamic prefers-reduced-motion Observer & Shake/Flash Governor (#4678: Cyanotype Press) */
(function initMotionSafety_4678() {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  const STORAGE_KEY = "av_reduced_motion_4678";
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
    if (!document.getElementById("av-motion-btn-4678")) {
      btn = document.createElement("button");
      btn.id = "av-motion-btn-4678";
      btn.type = "button";
      btn.className = "av-motion-toggle-btn";
      btn.setAttribute("aria-label", "Toggle reduced motion for Cyanotype Press");
      btn.addEventListener("click", toggle);
      document.body.appendChild(btn);
      apply();
    }
    if (mq && typeof mq.addEventListener === "function") mq.addEventListener("change", apply);
    window.addEventListener("message", onMessage);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
  else init();
  window.__avMotionGovernor_4678 = { isReduced, capShake, allowFlash, toggle, teardown };
})();
