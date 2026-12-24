(function () {
  'use strict';

  const canvas = document.getElementById('ct-canvas');
  const ctx = canvas.getContext('2d');
  const stageEl = document.getElementById('ct-stage');
  const phaseEl = document.getElementById('ct-phase');
  const modal = document.getElementById('ct-modal');

  let stage = 1;
  let plane = 'RED';
  let player = { x: 60, y: 190, r: 10 };
  const barriers = [
    { x: 240, plane: 'CYAN' },
    { x: 420, plane: 'RED' },
    { x: 580, plane: 'CYAN' }
  ];

  function resetStage() {
    player = { x: 60, y: 190, r: 10 };
  }

  function tick() {
    for (const b of barriers) {
      if (Math.abs(player.x - b.x) < player.r + 6 && b.plane !== plane) {
        resetStage();
      }
    }

    if (player.x > canvas.width - 36) {
      stage = (stage % 10) + 1;
      resetStage();
    }

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Goal
    ctx.fillStyle = 'rgba(52, 211, 153, 0.25)';
    ctx.fillRect(canvas.width - 36, 0, 36, canvas.height);

    // Barriers
    for (const b of barriers) {
      ctx.fillStyle = b.plane === 'RED' ? '#f43f5e' : '#22d3ee';
      ctx.globalAlpha = b.plane === plane ? 0.25 : 0.9;
      ctx.fillRect(b.x - 6, 0, 12, canvas.height);
    }
    ctx.globalAlpha = 1;

    // Player
    ctx.fillStyle = plane === 'RED' ? '#f43f5e' : '#22d3ee';
    ctx.beginPath();
    ctx.arc(player.x, player.y, player.r, 0, Math.PI * 2);
    ctx.fill();

    stageEl.textContent = `Stage ${stage} / 10`;
    phaseEl.textContent = `Plane: ${plane}`;
    requestAnimationFrame(tick);
  }

  function togglePhase() {
    plane = plane === 'RED' ? 'CYAN' : 'RED';
  }

  document.getElementById('ct-shift-btn').addEventListener('click', togglePhase);
  document.getElementById('ct-reset-btn').addEventListener('click', resetStage);
  document.getElementById('ct-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('ct-close-modal').addEventListener('click', () => { modal.hidden = true; });
  window.addEventListener('keydown', (e) => {
    const step = 18;
    if (e.key === 'w' || e.key === 'W' || e.key === 'ArrowUp') player.y = Math.max(16, player.y - step);
    else if (e.key === 's' || e.key === 'S' || e.key === 'ArrowDown') player.y = Math.min(canvas.height - 16, player.y + step);
    else if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') player.x = Math.max(16, player.x - step);
    else if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') player.x = Math.min(canvas.width - 16, player.x + step);
    else if (e.code === 'Space' || e.key === 'Shift') { e.preventDefault(); togglePhase(); }
    else if (e.key === 'Escape') modal.hidden = true;
  });

  tick();
})();


/* Dynamic prefers-reduced-motion Observer & Shake/Flash Governor (#4665: Chroma Tear) */
(function initMotionSafety_4665() {
  if (typeof window === "undefined" || typeof document === "undefined") return;

  const STORAGE_KEY = "av_reduced_motion_4665";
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
    if (document.getElementById("av-motion-btn-4665")) return;
    liveRegion = document.createElement("div");
    liveRegion.className = "av-motion-sr-live";
    liveRegion.setAttribute("role", "status");
    liveRegion.setAttribute("aria-live", "polite");
    document.body.appendChild(liveRegion);

    toggleBtn = document.createElement("button");
    toggleBtn.id = "av-motion-btn-4665";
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

  window.__avMotionGovernor_4665 = {
    isReduced: isReduced,
    capShake: capShake,
    allowFlash: allowFlash,
    clampParticles: clampParticles,
    toggleOverride: toggleOverride,
    teardown: teardown,
  };
})();
