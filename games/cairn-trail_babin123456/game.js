(() => {
  const canvas = document.getElementById('ridge-canvas');
  const ctx = canvas.getContext('2d');

  const LEGS = Array.from({ length: 10 }, (_, i) => ({
    targetBearing: 35 + ((i * 25) % 110)
  }));

  const state = {
    legIdx: 0,
    cairns: 8,
    warmth: 100,
    bearing: 90,
    whiteout: false,
    px: 120,
    py: 340,
    placedCairns: [],
    done: false
  };

  const el = {
    legLabel: document.getElementById('leg-label'),
    cairnVal: document.getElementById('cairn-val'),
    warmthVal: document.getElementById('warmth-val'),
    visVal: document.getElementById('vis-val'),
    bearingSlider: document.getElementById('bearing-slider'),
    bearingReadout: document.getElementById('bearing-readout'),
    btnCairn: document.getElementById('btn-cairn'),
    btnMarch: document.getElementById('btn-march'),
    btnReset: document.getElementById('btn-reset'),
    btnNext: document.getElementById('btn-next'),
    statusBanner: document.getElementById('status-banner'),
    helpModal: document.getElementById('help-modal'),
    btnHelp: document.getElementById('btn-help'),
    btnCloseHelp: document.getElementById('btn-close-help')
  };

  function loadLeg(idx) {
    state.legIdx = idx;
    state.px = 120;
    state.py = 340;
    state.placedCairns = [];
    state.done = false;
    el.btnNext.disabled = true;
    el.statusBanner.className = 'status-banner';
    el.statusBanner.textContent = `Target ridge bearing: ~${LEGS[idx].targetBearing} deg. Stack a cairn and march!`;
    updateHUD();
  }

  function updateHUD() {
    el.legLabel.textContent = `${state.legIdx + 1} / ${LEGS.length}`;
    el.cairnVal.textContent = `${state.cairns}`;
    el.warmthVal.textContent = `${Math.round(state.warmth)}%`;
    el.visVal.textContent = state.whiteout ? 'WHITEOUT' : 'CLEAR';
    el.bearingReadout.textContent = `${state.bearing}`;
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // Snowfield
    ctx.fillStyle = state.whiteout ? '#e2e8f0' : '#cbd5e1';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Target hut
    const targetB = LEGS[state.legIdx].targetBearing;
    const radT = ((targetB - 90) * Math.PI) / 180;
    const hx = 120 + Math.cos(radT) * 420;
    const hy = 340 + Math.sin(radT) * 200;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(hx - 12, hy - 12, 24, 24);

    // Cairns
    state.placedCairns.forEach((c) => {
      ctx.fillStyle = '#475569';
      ctx.beginPath(); ctx.arc(c.x, c.y, 7, 0, Math.PI * 2); ctx.fill();
    });

    // Hiker
    ctx.fillStyle = '#ef4444';
    ctx.beginPath(); ctx.arc(state.px, state.py, 9, 0, Math.PI * 2); ctx.fill();

    requestAnimationFrame(draw);
  }

  el.bearingSlider.addEventListener('input', (e) => {
    state.bearing = Number(e.target.value);
    updateHUD();
  });

  el.btnCairn.addEventListener('click', () => {
    if (state.cairns <= 0) return;
    state.cairns -= 1;
    state.placedCairns.push({ x: state.px, y: state.py });
    updateHUD();
  });

  el.btnMarch.addEventListener('click', () => {
    if (state.done) return;
    const targetB = LEGS[state.legIdx].targetBearing;
    const diff = Math.abs(state.bearing - targetB);
    if (diff <= 15) {
      state.done = true;
      state.px = 520;
      state.py = 220;
      el.statusBanner.className = 'status-banner ok';
      el.statusBanner.textContent = 'Reached ridge shelter safely!';
      el.btnNext.disabled = state.legIdx >= LEGS.length - 1;
    } else {
      state.warmth = Math.max(0, state.warmth - 18);
      el.statusBanner.className = 'status-banner bad';
      el.statusBanner.textContent = `Off bearing by ${diff} deg! Lost 18% warmth.`;
    }
    updateHUD();
  });

  el.btnReset.addEventListener('click', () => { state.cairns = 8; state.warmth = 100; loadLeg(0); });
  el.btnNext.addEventListener('click', () => { if (state.legIdx < LEGS.length - 1) loadLeg(state.legIdx + 1); });
  el.btnHelp.addEventListener('click', () => el.helpModal.classList.remove('hidden'));
  el.btnCloseHelp.addEventListener('click', () => el.helpModal.classList.add('hidden'));

  loadLeg(0);
  requestAnimationFrame(draw);
})();


/* Unified Mobile Touch/Pointer Controls & Safe-Area HUD (#4638: Cairn Trail) */
(function initMobileTouchController_4638() {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  const activePointers = new Map();
  const heldKeys = new Set();
  const lastGestureAt = new Map();
  let destroyed = false;
  let hudEl = null;
  let pauseEl = null;
  let hintEl = null;
  let orientationTimer = 0;

  function prefersReducedMotion() {
    return typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  function isCoarsePointer() {
    return (typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches) ||
      ("ontouchstart" in window) ||
      (navigator.maxTouchPoints > 0) ||
      (window.innerWidth <= 768);
  }

  function dispatchSyntheticKey(type, key, code) {
    if (destroyed) return;
    try {
      const ev = new KeyboardEvent(type, { key: key, code: code || key, bubbles: true, cancelable: true });
      window.dispatchEvent(ev);
      document.dispatchEvent(ev);
    } catch (_) {}
  }

  function pressKey(key, code) {
    if (heldKeys.has(key)) return;
    heldKeys.add(key);
    dispatchSyntheticKey("keydown", key, code);
  }

  function releaseKey(key, code) {
    if (!heldKeys.has(key)) return;
    heldKeys.delete(key);
    dispatchSyntheticKey("keyup", key, code);
  }

  function releaseAllKeys() {
    heldKeys.forEach(function (k) { dispatchSyntheticKey("keyup", k, k); });
    heldKeys.clear();
  }

  function spawnRipple(clientX, clientY) {
    if (destroyed || prefersReducedMotion() || !Number.isFinite(clientX) || !Number.isFinite(clientY)) return;
    const ripple = document.createElement("span");
    ripple.className = "av-touch-ripple";
    ripple.style.left = Math.round(clientX) + "px";
    ripple.style.top = Math.round(clientY) + "px";
    ripple.setAttribute("aria-hidden", "true");
    document.body.appendChild(ripple);
    window.setTimeout(function () { if (ripple.parentNode) ripple.parentNode.removeChild(ripple); }, 300);
  }

  function canTriggerGesture(name, cooldownMs) {
    const now = Date.now();
    const prev = lastGestureAt.get(name) || 0;
    if (now - prev < cooldownMs) return false;
    lastGestureAt.set(name, now);
    return true;
  }

  function bindVirtualButton(btn, key, code) {
    function onDown(event) {
      event.preventDefault();
      if (!canTriggerGesture(key, 18)) return;
      if (typeof btn.setPointerCapture === "function" && event.pointerId != null) {
        try { btn.setPointerCapture(event.pointerId); } catch (_) {}
      }
      activePointers.set(event.pointerId || key, { btn, key, code });
      btn.classList.add("is-pressed");
      btn.setAttribute("aria-pressed", "true");
      spawnRipple(event.clientX, event.clientY);
      pressKey(key, code);
    }
    function onUp(event) {
      activePointers.delete(event.pointerId || key);
      btn.classList.remove("is-pressed");
      btn.setAttribute("aria-pressed", "false");
      releaseKey(key, code);
    }
    btn.addEventListener("pointerdown", onDown, { passive: false });
    btn.addEventListener("pointerup", onUp, { passive: true });
    btn.addEventListener("pointercancel", onUp, { passive: true });
    btn.addEventListener("lostpointercapture", onUp, { passive: true });
  }

  function makeButton(label, ariaLabel, className, key, code) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "av-touch-btn " + className;
    btn.textContent = label;
    btn.setAttribute("aria-label", ariaLabel);
    btn.setAttribute("aria-pressed", "false");
    bindVirtualButton(btn, key, code);
    return btn;
  }

  function buildHud() {
    if (document.getElementById("av-touch-hud-4638")) return;
    hudEl = document.createElement("div");
    hudEl.id = "av-touch-hud-4638";
    hudEl.className = "av-touch-hud" + (isCoarsePointer() ? " is-visible" : "");
    hudEl.setAttribute("role", "group");
    hudEl.setAttribute("aria-label", "Touch game controls for Cairn Trail");

    const dpad = document.createElement("div");
    dpad.className = "av-dpad";
    dpad.appendChild(makeButton("Up", "Move up", "av-dpad-up", "ArrowUp", "ArrowUp"));
    dpad.appendChild(makeButton("Left", "Move left", "av-dpad-left", "ArrowLeft", "ArrowLeft"));
    dpad.appendChild(makeButton("Right", "Move right", "av-dpad-right", "ArrowRight", "ArrowRight"));
    dpad.appendChild(makeButton("Down", "Move down", "av-dpad-down", "ArrowDown", "ArrowDown"));

    const actions = document.createElement("div");
    actions.className = "av-actions";
    actions.appendChild(makeButton("Act", "Primary action", "av-act-btn", " ", "Space"));
    actions.appendChild(makeButton("Reset", "Reset or secondary action", "av-reset-btn", "r", "KeyR"));

    hudEl.appendChild(dpad);
    hudEl.appendChild(actions);
    document.body.appendChild(hudEl);

    hintEl = document.createElement("div");
    hintEl.className = "av-kbd-hint-bar";
    hintEl.setAttribute("role", "status");
    hintEl.textContent = "Arrows / Space / R";
    document.body.appendChild(hintEl);

    pauseEl = document.createElement("div");
    pauseEl.className = "av-pause-veil";
    pauseEl.setAttribute("role", "alert");
    pauseEl.textContent = "Paused - return to tab to resume";
    document.body.appendChild(pauseEl);
  }

  function syncHudVisibility() {
    if (hudEl) hudEl.classList.toggle("is-visible", isCoarsePointer());
  }

  function onVisibilityChange() {
    if (!pauseEl) return;
    if (document.hidden) { releaseAllKeys(); pauseEl.classList.add("is-open"); }
    else { pauseEl.classList.remove("is-open"); }
  }

  function onOrientationChange() {
    releaseAllKeys();
    if (orientationTimer) clearTimeout(orientationTimer);
    orientationTimer = window.setTimeout(syncHudVisibility, 120);
  }

  function onMessage(event) {
    if (event && event.data && event.data.type === "ARCADEVERSE_TEARDOWN") teardown();
  }

  function teardown() {
    destroyed = true;
    releaseAllKeys();
    activePointers.clear();
    if (orientationTimer) clearTimeout(orientationTimer);
    document.removeEventListener("visibilitychange", onVisibilityChange);
    window.removeEventListener("orientationchange", onOrientationChange);
    window.removeEventListener("resize", syncHudVisibility);
    window.removeEventListener("message", onMessage);
    if (hudEl && hudEl.parentNode) hudEl.parentNode.removeChild(hudEl);
    if (pauseEl && pauseEl.parentNode) pauseEl.parentNode.removeChild(pauseEl);
    if (hintEl && hintEl.parentNode) hintEl.parentNode.removeChild(hintEl);
  }

  function init() {
    if (destroyed) return;
    buildHud();
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("orientationchange", onOrientationChange);
    window.addEventListener("resize", syncHudVisibility, { passive: true });
    window.addEventListener("message", onMessage);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
