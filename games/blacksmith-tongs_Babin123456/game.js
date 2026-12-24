(() => {
  const canvas = document.getElementById('bt-canvas');
  const ctx = canvas.getContext('2d');
  const levelEl = document.getElementById('bt-level');
  const tempEl = document.getElementById('bt-temp');
  const progEl = document.getElementById('bt-prog');
  const defectsEl = document.getElementById('bt-defects');
  const modal = document.getElementById('bt-modal');

  let level = 1;
  let temp = 840;
  let progress = 0;
  let defects = 0;
  let hammerFlash = 0;
  let lastTime = performance.now();

  function resetOrder(lvl) {
    level = lvl;
    temp = 860;
    progress = 0;
    defects = 0;
    hammerFlash = 0;
    updateHUD();
  }

  function pumpBellows() {
    temp = Math.min(1150, temp + 95);
    updateHUD();
  }

  function strikeBillet() {
    hammerFlash = 0.18;
    if (temp >= 750 && temp <= 1080) {
      progress = Math.min(100, progress + Math.max(10, 22 - level));
    } else {
      defects += 1;
      progress = Math.min(100, progress + 4);
    }
    updateHUD();
  }

  function quenchOil() {
    if (progress >= 100) {
      resetOrder(level >= 10 ? 1 : level + 1);
    } else {
      temp = Math.max(180, temp - 350);
      updateHUD();
    }
  }

  function updateHUD() {
    levelEl.textContent = `${level} / 10`;
    tempEl.textContent = `${Math.round(temp)} C`;
    progEl.textContent = `${progress}%`;
    defectsEl.textContent = `${defects}`;
  }

  function billetColor(t) {
    if (t > 1000) return '#fef08a';
    if (t > 850) return '#fb923c';
    if (t > 700) return '#dc2626';
    return '#57534e';
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    temp = Math.max(220, temp - (26 + level * 2) * dt);
    hammerFlash = Math.max(0, hammerFlash - dt);
    updateHUD();

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Anvil
    ctx.fillStyle = '#292524';
    ctx.fillRect(260, 230, 380, 70);
    ctx.fillRect(340, 300, 220, 40);

    // Billet
    const width = 180 + progress * 1.4;
    const height = Math.max(22, 46 - progress * 0.2);
    ctx.fillStyle = billetColor(temp);
    ctx.fillRect(450 - width / 2, 230 - height, width, height);

    if (hammerFlash > 0) {
      ctx.fillStyle = 'rgba(254, 240, 138, 0.75)';
      ctx.fillRect(420, 120, 60, 70);
    }

    requestAnimationFrame(loop);
  }

  document.getElementById('bt-bellows-btn').addEventListener('click', pumpBellows);
  document.getElementById('bt-strike-btn').addEventListener('click', strikeBillet);
  document.getElementById('bt-quench-btn').addEventListener('click', quenchOil);
  document.getElementById('bt-restart-btn').addEventListener('click', () => resetOrder(1));
  document.getElementById('bt-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('bt-close-modal').addEventListener('click', () => { modal.hidden = true; });

  window.addEventListener('keydown', (e) => {
    if (e.key === ' ') { e.preventDefault(); strikeBillet(); }
    if (e.key === 'h' || e.key === 'H') pumpBellows();
    if (e.key === 'q' || e.key === 'Q') quenchOil();
    if (e.key === 'Escape') modal.hidden = true;
  });

  resetOrder(1);
  requestAnimationFrame(loop);
})();


/* Unified Mobile Touch/Pointer Controls & Safe-Area HUD (#4624: Blacksmith Tongs) */
(function initMobileTouchController_4624() {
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
    if (document.getElementById("av-touch-hud-4624")) return;
    hudEl = document.createElement("div");
    hudEl.id = "av-touch-hud-4624";
    hudEl.className = "av-touch-hud" + (isCoarsePointer() ? " is-visible" : "");
    hudEl.setAttribute("role", "group");
    hudEl.setAttribute("aria-label", "Touch game controls for Blacksmith Tongs");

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

  window.__avTouchController_4624 = {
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
