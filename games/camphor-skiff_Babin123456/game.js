(() => {
  const canvas = document.getElementById('cs-canvas');
  const ctx = canvas.getContext('2d');
  const modal = document.getElementById('cs-modal');

  let level = 1;
  let score = 0;
  let x = 100;
  let y = 170;
  let heading = 0;
  let gate = { x: 640, y: 170, r: 24 };

  function loop() {
    const rad = (heading * Math.PI) / 180;
    x = (x + Math.cos(rad) * 2.2 + canvas.width) % canvas.width;
    y = Math.max(24, Math.min(canvas.height - 24, y + Math.sin(rad) * 2.2));

    if (Math.hypot(x - gate.x, y - gate.y) < gate.r + 12) {
      score += 100 * level;
      level = level >= 10 ? 1 : level + 1;
      gate = { x: 140 + Math.random() * 520, y: 50 + Math.random() * 240, r: 24 };
    }

    document.getElementById('cs-level').textContent = `${level} / 10`;
    document.getElementById('cs-head').textContent = `${Math.round(heading)} deg`;
    document.getElementById('cs-score').textContent = `${score}`;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#34d399';
    ctx.beginPath();
    ctx.arc(gate.x, gate.y, gate.r, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(x, y, 10, 0, Math.PI * 2);
    ctx.fill();

    requestAnimationFrame(loop);
  }

  document.getElementById('cs-left').addEventListener('click', () => { heading -= 18; });
  document.getElementById('cs-right').addEventListener('click', () => { heading += 18; });
  document.getElementById('cs-restart-btn').addEventListener('click', () => { level = 1; score = 0; x = 100; y = 170; heading = 0; });
  document.getElementById('cs-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('cs-close-modal').addEventListener('click', () => { modal.hidden = true; });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') heading -= 15;
    if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') heading += 15;
    if (e.key === 'Escape') modal.hidden = true;
  });

  requestAnimationFrame(loop);
})();


/* Dynamic prefers-reduced-motion Observer & Shake/Flash Governor (#4662: Camphor Skiff) */
(function initMotionSafety_4662() {
  if (typeof window === "undefined" || typeof document === "undefined") return;

  const STORAGE_KEY = "av_reduced_motion_4662";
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
    if (document.getElementById("av-motion-btn-4662")) return;
    liveRegion = document.createElement("div");
    liveRegion.className = "av-motion-sr-live";
    liveRegion.setAttribute("role", "status");
    liveRegion.setAttribute("aria-live", "polite");
    document.body.appendChild(liveRegion);

    toggleBtn = document.createElement("button");
    toggleBtn.id = "av-motion-btn-4662";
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

  window.__avMotionGovernor_4662 = {
    isReduced: isReduced,
    capShake: capShake,
    allowFlash: allowFlash,
    clampParticles: clampParticles,
    toggleOverride: toggleOverride,
    teardown: teardown,
  };
})();
