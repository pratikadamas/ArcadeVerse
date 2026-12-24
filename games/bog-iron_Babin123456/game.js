(function () {
  'use strict';

  const canvas = document.getElementById('bi-canvas');
  const ctx = canvas.getContext('2d');
  const levelEl = document.getElementById('bi-level');
  const tempEl = document.getElementById('bi-temp');
  const bloomEl = document.getElementById('bi-bloom');
  const modal = document.getElementById('bi-modal');

  let smelt = 1;
  let temp = 950;
  let slag = 20;
  let bloom = 0;

  function tick() {
    temp = Math.max(700, temp - 1.2);
    slag = Math.min(100, slag + 0.15);
    if (temp >= 1150 && temp <= 1320 && slag < 75) {
      bloom = Math.min(100, bloom + 0.25);
    }
    if (bloom >= 100) {
      smelt = (smelt % 10) + 1;
      bloom = 0;
      slag = 20;
    }

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Clay bloomery shaft
    ctx.fillStyle = '#44403c';
    ctx.fillRect(280, 40, 200, 300);

    // Reduction zone glow
    const glow = Math.max(0, Math.min(1, (temp - 800) / 550));
    ctx.fillStyle = `rgba(249, 115, 22, ${glow.toFixed(2)})`;
    ctx.fillRect(300, 180, 160, 140);

    // Slag layer
    ctx.fillStyle = '#a8a29e';
    ctx.fillRect(300, 320 - slag * 0.6, 160, slag * 0.6);

    levelEl.textContent = `Smelt ${smelt} / 10`;
    tempEl.textContent = `Temp: ${Math.round(temp)} C`;
    bloomEl.textContent = `Bloom: ${Math.round(bloom)}%`;
    requestAnimationFrame(tick);
  }

  function pump() { temp = Math.min(1400, temp + 45); }
  function tapSlag() { slag = Math.max(0, slag - 35); }

  document.getElementById('bi-bellows-btn').addEventListener('click', pump);
  document.getElementById('bi-tap-btn').addEventListener('click', tapSlag);
  document.getElementById('bi-reset-btn').addEventListener('click', () => { temp = 950; slag = 20; bloom = 0; });
  document.getElementById('bi-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('bi-close-modal').addEventListener('click', () => { modal.hidden = true; });
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); pump(); }
    else if (e.key.toLowerCase() === 't') { tapSlag(); }
    else if (e.key === 'Escape') { modal.hidden = true; }
  });

  tick();
})();


/* Unified Mobile Touch/Pointer Controls & Safe-Area HUD (#4627: Bog Iron) */
(function initMobileTouchController_4627() {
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
      const ev = new KeyboardEvent(type, {
        key: key,
        code: code || key,
        bubbles: true,
        cancelable: true,
      });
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
    heldKeys.forEach(function (k) {
      dispatchSyntheticKey("keyup", k, k);
    });
    heldKeys.clear();
  }

  function spawnRipple(clientX, clientY) {
    if (destroyed || prefersReducedMotion()) return;
    if (!Number.isFinite(clientX) || !Number.isFinite(clientY)) return;
    const ripple = document.createElement("span");
    ripple.className = "av-touch-ripple";
    ripple.style.left = Math.round(clientX) + "px";
    ripple.style.top = Math.round(clientY) + "px";
    ripple.setAttribute("aria-hidden", "true");
    document.body.appendChild(ripple);
    window.setTimeout(function () {
      if (ripple.parentNode) ripple.parentNode.removeChild(ripple);
    }, 300);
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
      const pid = event.pointerId || key;
      activePointers.delete(pid);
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
    if (document.getElementById("av-touch-hud-4627")) return;
    hudEl = document.createElement("div");
    hudEl.id = "av-touch-hud-4627";
    hudEl.className = "av-touch-hud" + (isCoarsePointer() ? " is-visible" : "");
    hudEl.setAttribute("role", "group");
    hudEl.setAttribute("aria-label", "Touch game controls for Bog Iron");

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
    if (!hudEl) return;
    hudEl.classList.toggle("is-visible", isCoarsePointer());
  }

  function onVisibilityChange() {
    if (!pauseEl) return;
    if (document.hidden) {
      releaseAllKeys();
      pauseEl.classList.add("is-open");
    } else {
      pauseEl.classList.remove("is-open");
    }
  }

  function onOrientationChange() {
    releaseAllKeys();
    if (orientationTimer) clearTimeout(orientationTimer);
    orientationTimer = window.setTimeout(syncHudVisibility, 120);
  }

  function onMessage(event) {
    if (event && event.data && event.data.type === "ARCADEVERSE_TEARDOWN") {
      teardown();
    }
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

  window.__avTouchController_4627 = {
    getState: function () {
      return {
        destroyed: destroyed,
        activePointers: activePointers.size,
        heldKeys: Array.from(heldKeys),
        coarsePointer: isCoarsePointer(),
      };
    },
    teardown: teardown,
  };
})();
