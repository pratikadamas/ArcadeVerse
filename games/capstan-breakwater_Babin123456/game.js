(() => {
  const canvas = document.getElementById('harborCanvas');
  const ctx = canvas.getContext('2d');
  const surgeEl = document.getElementById('surgeDisplay');
  const loadEl = document.getElementById('loadDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const tensionSlider = document.getElementById('tensionSlider');
  const tensionVal = document.getElementById('tensionVal');
  const braceBtn = document.getElementById('braceBtn');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  const W = canvas.width;
  const H = canvas.height;
  let surge = 1;
  let score = 0;
  let wavePhase = 0;
  let lastTime = performance.now();

  function getChainLoad() {
    const wind = parseInt(tensionSlider.value, 10);
    const boreForce = 35 + surge * 5;
    return Math.round((wind + boreForce) / 2);
  }

  function updateHud() {
    const load = getChainLoad();
    surgeEl.textContent = `${surge} / 10`;
    loadEl.textContent = `${load}%`;
    loadEl.style.color = load >= 45 && load <= 80 ? '#4ade80' : '#f87171';
    scoreEl.textContent = `${score}`;
  }

  function braceSurge() {
    const load = getChainLoad();
    if (load >= 45 && load <= 80) {
      score += 110 + surge * 15;
      surge = surge >= 10 ? 1 : surge + 1;
    } else {
      score = Math.max(0, score - 25);
    }
    updateHud();
  }

  function draw(dt) {
    wavePhase += dt * (2 + surge * 0.25);
    ctx.clearRect(0, 0, W, H);

    // Harbor water
    ctx.fillStyle = '#0369a1';
    ctx.fillRect(0, 220 + Math.sin(wavePhase) * 14, W, H);

    // Stone piers
    ctx.fillStyle = '#475569';
    ctx.fillRect(0, 140, 110, 320);
    ctx.fillRect(W - 110, 140, 110, 320);

    // Catenary harbor chain
    const sag = 110 - parseInt(tensionSlider.value, 10);
    const load = getChainLoad();
    ctx.strokeStyle = load >= 45 && load <= 80 ? '#4ade80' : '#f59e0b';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(110, 180);
    ctx.quadraticCurveTo(W / 2, 180 + sag, W - 110, 180);
    ctx.stroke();
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    draw(dt);
    requestAnimationFrame(loop);
  }

  tensionSlider.addEventListener('input', () => { tensionVal.textContent = tensionSlider.value; updateHud(); });
  braceBtn.addEventListener('click', braceSurge);
  resetBtn.addEventListener('click', () => { surge = 1; score = 0; updateHud(); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); braceSurge(); }
    if (e.key === 'Escape') helpModal.classList.add('hidden');
  });

  updateHud();
  requestAnimationFrame(loop);
})();


/* Dynamic prefers-reduced-motion Observer & Shake/Flash Governor (#4663: Capstan Breakwater) */
(function initMotionSafety_4663() {
  if (typeof window === "undefined" || typeof document === "undefined") return;

  const STORAGE_KEY = "av_reduced_motion_4663";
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
    if (document.getElementById("av-motion-btn-4663")) return;
    liveRegion = document.createElement("div");
    liveRegion.className = "av-motion-sr-live";
    liveRegion.setAttribute("role", "status");
    liveRegion.setAttribute("aria-live", "polite");
    document.body.appendChild(liveRegion);

    toggleBtn = document.createElement("button");
    toggleBtn.id = "av-motion-btn-4663";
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

  window.__avMotionGovernor_4663 = {
    isReduced: isReduced,
    capShake: capShake,
    allowFlash: allowFlash,
    clampParticles: clampParticles,
    toggleOverride: toggleOverride,
    teardown: teardown,
  };
})();
