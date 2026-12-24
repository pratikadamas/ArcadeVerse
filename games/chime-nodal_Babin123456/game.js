(() => {
  'use strict';

  const canvas = document.getElementById('chimeCanvas');
  const ctx = canvas.getContext('2d');
  const stageEl = document.getElementById('stageDisplay');
  const sustainEl = document.getElementById('sustainDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const statusEl = document.getElementById('statusBanner');
  const posSlider = document.getElementById('posSlider');
  const posVal = document.getElementById('posVal');
  const strikeBtn = document.getElementById('strikeBtn');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  const W = canvas.width;
  const H = canvas.height;
  const FREQS = [261.6, 293.7, 329.6, 349.2, 392.0, 440.0, 493.9, 523.3, 587.3, 659.3];

  let stage = 1;
  let score = 0;
  let vib = 0;
  let audioCtx = null;
  let rafId = null;
  let lastTime = performance.now();

  function getErr() {
    return Math.abs(parseFloat(posSlider.value) - 22.4);
  }

  function updateHud() {
    const err = getErr();
    stageEl.textContent = `${stage} / 10`;
    sustainEl.textContent = err <= 1.2 ? 'Pure Node' : 'Damped';
    sustainEl.style.color = err <= 1.2 ? '#4ade80' : '#f87171';
    scoreEl.textContent = String(score);
  }

  function playChime(freq, pure) {
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + (pure ? 1.8 : 0.25));
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + (pure ? 1.9 : 0.3));
    } catch (_) {}
  }

  function drillStrike() {
    vib = 1;
    const err = getErr();
    const pure = err <= 1.2;
    playChime(FREQS[(stage - 1) % FREQS.length], pure);
    if (pure) {
      score += 130 + stage * 15;
      stage = stage >= 10 ? 1 : stage + 1;
      statusEl.textContent = `Pure nodal sustain! Advancing to tube ${stage}.`;
    } else {
      score = Math.max(0, score - 20);
      statusEl.textContent = 'Damped tone — drill closer to the 22.4% fundamental node!';
    }
    updateHud();
  }

  function render(dt) {
    if (vib > 0) vib = Math.max(0, vib - dt * 1.6);
    ctx.clearRect(0, 0, W, H);

    const startX = 120;
    const len = 660;
    const cy = H / 2;
    const posPct = parseFloat(posSlider.value) / 100;
    const pinX = startX + len * posPct;
    const nodeX = startX + len * 0.224;

    // Vibrating brass tube
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 22;
    ctx.beginPath();
    for (let i = 0; i <= 40; i++) {
      const t = i / 40;
      const x = startX + t * len;
      const mode = Math.cos((t - 0.5) * Math.PI * 1.5);
      const y = cy + Math.sin(vib * 28) * vib * 16 * mode;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // True nodal guide line
    ctx.strokeStyle = 'rgba(74, 222, 128, 0.55)';
    ctx.setLineDash([6, 6]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(nodeX, 90);
    ctx.lineTo(nodeX, H - 90);
    ctx.stroke();
    ctx.setLineDash([]);

    // Player drilled suspension pin
    ctx.fillStyle = getErr() <= 1.2 ? '#4ade80' : '#f59e0b';
    ctx.beginPath();
    ctx.arc(pinX, cy, 12, 0, Math.PI * 2);
    ctx.fill();
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    render(dt);
    rafId = requestAnimationFrame(loop);
  }

  posSlider.addEventListener('input', () => { posVal.textContent = parseFloat(posSlider.value).toFixed(1); updateHud(); });
  strikeBtn.addEventListener('click', drillStrike);
  resetBtn.addEventListener('click', () => { stage = 1; score = 0; updateHud(); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); drillStrike(); }
    if (e.key === 'Escape') helpModal.classList.add('hidden');
  });
  window.addEventListener('message', (e) => {
    if (e.data && e.data.type === 'ARCADEVERSE_TEARDOWN') {
      if (rafId !== null) { cancelAnimationFrame(rafId); rafId = null; }
      if (audioCtx) { audioCtx.close().catch(() => {}); audioCtx = null; }
    }
  });

  updateHud();
  rafId = requestAnimationFrame(loop);
})();


/* Dynamic prefers-reduced-motion Observer & Shake/Flash Governor (#4664: Chime Nodal) */
(function initMotionSafety_4664() {
  if (typeof window === "undefined" || typeof document === "undefined") return;

  const STORAGE_KEY = "av_reduced_motion_4664";
  const MAX_SHAKE_AMP_REDUCED = 0;
  const MAX_SHAKE_AMP_NORMAL = 12;
  const MAX_FLASH_HZ = 3;
  const MIN_FLASH_INTERVAL_MS = Math.ceil(1000 / MAX_FLASH_HZ);

  let mediaQuery = typeof window.matchMedia === "function"
    ? window.matchMedia("(prefers-reduced-motion: reduce)")
    : null;
  let userOverride = null;
  let lastFlashAt = 0;
  let toggleBtn = null;
  let liveRegion = null;
  let destroyed = false;

  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === "true") userOverride = true;
    else if (saved === "false") userOverride = false;
  } catch (_) {}

  function isReduced() {
    if (userOverride !== null) return userOverride;
    return Boolean(mediaQuery && mediaQuery.matches);
  }

  function announce(message) {
    if (!liveRegion) return;
    liveRegion.textContent = "";
    window.setTimeout(function () {
      if (liveRegion) liveRegion.textContent = String(message || "");
    }, 20);
  }

  function applyState() {
    if (destroyed) return;
    const reduced = isReduced();
    document.documentElement.classList.toggle("av-reduced-motion", reduced);
    document.documentElement.setAttribute("data-reduced-motion", reduced ? "true" : "false");
    if (toggleBtn) {
      toggleBtn.setAttribute("aria-pressed", reduced ? "true" : "false");
      toggleBtn.textContent = reduced ? "Motion: Reduced" : "Motion: Full";
    }
  }

  function capShake(amplitude, durationMs) {
    const amp = Math.max(0, Number(amplitude || 0));
    const dur = Math.max(0, Number(durationMs || 0));
    if (isReduced()) {
      return { amplitude: MAX_SHAKE_AMP_REDUCED, durationMs: 0, suppressed: true };
    }
    return {
      amplitude: Math.min(amp, MAX_SHAKE_AMP_NORMAL),
      durationMs: Math.min(dur, 450),
      suppressed: false,
    };
  }

  function allowFlash(nowMs) {
    if (isReduced()) return false;
    const now = typeof nowMs === "number" ? nowMs : Date.now();
    if (now - lastFlashAt < MIN_FLASH_INTERVAL_MS) return false;
    lastFlashAt = now;
    return true;
  }

  function clampParticles(count, velocity) {
    const c = Math.max(0, Math.floor(Number(count || 0)));
    const v = Math.max(0, Number(velocity || 0));
    if (isReduced()) {
      return { count: Math.min(c, 4), velocity: Math.min(v, 40), reduced: true };
    }
    return { count: Math.min(c, 120), velocity: Math.min(v, 600), reduced: false };
  }

  function toggleOverride() {
    userOverride = !isReduced();
    try {
      window.localStorage.setItem(STORAGE_KEY, userOverride ? "true" : "false");
    } catch (_) {}
    applyState();
    announce(userOverride ? "Reduced motion enabled" : "Full motion enabled");
  }

  function onMediaChange() {
    if (userOverride !== null) return;
    applyState();
    announce(isReduced() ? "System reduced motion active" : "System full motion active");
  }

  function buildControls() {
    if (document.getElementById("av-motion-btn-4664")) return;
    liveRegion = document.createElement("div");
    liveRegion.className = "av-motion-sr-live";
    liveRegion.setAttribute("role", "status");
    liveRegion.setAttribute("aria-live", "polite");
    document.body.appendChild(liveRegion);

    toggleBtn = document.createElement("button");
    toggleBtn.id = "av-motion-btn-4664";
    toggleBtn.type = "button";
    toggleBtn.className = "av-motion-toggle-btn";
    toggleBtn.setAttribute("aria-label", "Toggle reduced motion effects");
    toggleBtn.addEventListener("click", toggleOverride);
    document.body.appendChild(toggleBtn);
    applyState();
  }

  function onMessage(event) {
    if (event && event.data && event.data.type === "ARCADEVERSE_TEARDOWN") {
      teardown();
    }
  }

  function teardown() {
    destroyed = true;
    if (mediaQuery && typeof mediaQuery.removeEventListener === "function") {
      mediaQuery.removeEventListener("change", onMediaChange);
    }
    window.removeEventListener("message", onMessage);
    if (toggleBtn && toggleBtn.parentNode) toggleBtn.parentNode.removeChild(toggleBtn);
    if (liveRegion && liveRegion.parentNode) liveRegion.parentNode.removeChild(liveRegion);
  }

  function init() {
    if (destroyed) return;
    buildControls();
    if (mediaQuery && typeof mediaQuery.addEventListener === "function") {
      mediaQuery.addEventListener("change", onMediaChange);
    }
    window.addEventListener("message", onMessage);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }

  window.__avMotionGovernor_4664 = {
    isReduced: isReduced,
    capShake: capShake,
    allowFlash: allowFlash,
    clampParticles: clampParticles,
    toggleOverride: toggleOverride,
    teardown: teardown,
  };
})();
