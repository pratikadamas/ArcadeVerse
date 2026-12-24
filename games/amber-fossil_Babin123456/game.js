(() => {
  const gridEl = document.getElementById('am-grid');
  const levelEl = document.getElementById('am-level');
  const clearedEl = document.getElementById('am-cleared');
  const stressEl = document.getElementById('am-stress');
  const heatEl = document.getElementById('am-heat');
  const uvBtn = document.getElementById('am-uv-btn');
  const nextBtn = document.getElementById('am-next-btn');
  const modal = document.getElementById('am-modal');

  let level = 1;
  let uvOn = false;
  let highHeat = false;
  let stress = 0;
  let cells = [];

  function initNodule(lvl) {
    level = lvl;
    stress = 0;
    nextBtn.disabled = true;
    cells = Array.from({ length: 24 }, (_, i) => {
      const isInclusion = i === 9 || i === 10 || i === 14 || i === 15;
      const isCrack = !isInclusion && Math.random() < Math.min(0.35, 0.12 + lvl * 0.02);
      return { id: i, isInclusion, isCrack, cleared: false };
    });
    render();
  }

  function carveCell(idx) {
    const c = cells[idx];
    if (c.cleared || stress >= 100) return;
    if (c.isCrack) {
      stress = Math.min(100, stress + (highHeat ? 45 : 25));
      c.cleared = true;
    } else {
      c.cleared = true;
      if (highHeat) stress = Math.min(100, stress + 5);
    }
    render();
  }

  function render() {
    gridEl.innerHTML = '';
    const safeTotal = cells.filter((c) => !c.isCrack).length;
    const safeCleared = cells.filter((c) => !c.isCrack && c.cleared).length;
    const pct = Math.round((safeCleared / safeTotal) * 100);

    cells.forEach((c, i) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'am-cell';
      if (c.cleared) {
        btn.classList.add('cleared');
        if (c.isInclusion) {
          btn.classList.add('inclusion');
          btn.textContent = 'IN';
        }
      }
      if (uvOn && c.isCrack) btn.classList.add('uv-crack');
      btn.addEventListener('click', () => carveCell(i));
      gridEl.appendChild(btn);
    });

    levelEl.textContent = `${level} / 10`;
    clearedEl.textContent = `${pct}%`;
    stressEl.textContent = `${stress}%`;
    heatEl.textContent = highHeat ? 'Med' : 'Low';
    nextBtn.disabled = pct < 100 || stress >= 100;
  }

  uvBtn.addEventListener('click', () => {
    uvOn = !uvOn;
    uvBtn.textContent = uvOn ? 'UV Lamp: On' : 'UV Lamp: Off';
    render();
  });
  document.getElementById('am-heat-btn').addEventListener('click', () => {
    highHeat = !highHeat;
    render();
  });
  document.getElementById('am-restart-btn').addEventListener('click', () => initNodule(level));
  nextBtn.addEventListener('click', () => initNodule(level >= 10 ? 1 : level + 1));
  document.getElementById('am-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('am-close-modal').addEventListener('click', () => { modal.hidden = true; });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') modal.hidden = true; });

  initNodule(1);
})();


/* Unified Mobile Touch/Pointer Controls & Safe-Area HUD (#4619: Amber Fossil) */
(function initMobileTouchController_4619() {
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
    if (document.getElementById("av-touch-hud-4619")) return;
    hudEl = document.createElement("div");
    hudEl.id = "av-touch-hud-4619";
    hudEl.className = "av-touch-hud" + (isCoarsePointer() ? " is-visible" : "");
    hudEl.setAttribute("role", "group");
    hudEl.setAttribute("aria-label", "Touch game controls for Amber Fossil");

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

  window.__avTouchController_4619 = {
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
