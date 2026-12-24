(() => {
  const inflowIn = document.getElementById('bs-inflow');
  const mixIn = document.getElementById('bs-mix');
  const nextBtn = document.getElementById('bs-next-btn');
  const modal = document.getElementById('bs-modal');

  let level = 1;

  function render() {
    const inflow = Number(inflowIn.value);
    const mix = Number(mixIn.value);
    document.getElementById('bs-inflow-val').textContent = inflow;
    document.getElementById('bs-mix-val').textContent = mix;

    const ppt = Math.max(30, Math.min(180, 120 + level * 4 - inflow * 8));
    const o2 = Math.max(20, Math.min(100, 40 + mix * 8 - level * 2));
    const ok = ppt >= 70 && ppt <= 110 && o2 >= 65;
    const hatch = ok ? 92 : 40;

    document.getElementById('bs-level').textContent = `${level} / 10`;
    document.getElementById('bs-ppt').textContent = `${ppt} ppt`;
    document.getElementById('bs-o2').textContent = `${o2}%`;
    document.getElementById('bs-hatch').textContent = `${hatch}%`;
    nextBtn.disabled = !ok;
  }

  inflowIn.addEventListener('input', render);
  mixIn.addEventListener('input', render);
  nextBtn.addEventListener('click', () => { level = level >= 10 ? 1 : level + 1; render(); });
  document.getElementById('bs-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('bs-close-modal').addEventListener('click', () => { modal.hidden = true; });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') modal.hidden = true; });

  render();
})();


/* Unified Mobile Touch/Pointer Controls & Safe-Area HUD (#4632: Brine Shrimp) */
(function initMobileTouchController_4632() {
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
    if (document.getElementById("av-touch-hud-4632")) return;
    hudEl = document.createElement("div");
    hudEl.id = "av-touch-hud-4632";
    hudEl.className = "av-touch-hud" + (isCoarsePointer() ? " is-visible" : "");
    hudEl.setAttribute("role", "group");
    hudEl.setAttribute("aria-label", "Touch game controls for Brine Shrimp");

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
