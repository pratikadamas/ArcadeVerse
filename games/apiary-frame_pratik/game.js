(function () {
  "use strict";

  var SEASONS = 12;

  var state = {
    season: 1,
    score: 0,
    flavor: 100,
    agitation: 20,
    pestActive: false,
    cells: []
  };

  function generateFrame() {
    state.cells = [];
    for (var i = 0; i < 16; i++) {
      var r = Math.random();
      state.cells.push(r < 0.55 ? "capped" : r < 0.8 ? "brood" : "empty");
    }
    if (state.cells.indexOf("capped") === -1) state.cells[0] = "capped";
  }

  function renderGrid() {
    var grid = document.getElementById("af-grid");
    grid.innerHTML = "";
    state.cells.forEach(function (type, idx) {
      var btn = document.createElement("button");
      btn.className = "af-cell" + (type === "capped" ? " af-capped" : type === "brood" ? " af-brood" : "");
      btn.textContent = type === "capped" ? "HONEY" : type === "brood" ? "BROOD" : "EMPTY";
      btn.addEventListener("click", function () {
        if (type === "capped") {
          state.cells[idx] = "empty";
          state.score += Math.round(50 * (state.flavor / 100));
          state.agitation = Math.min(100, state.agitation + 6);
          if (state.cells.indexOf("capped") === -1) {
            state.season = (state.season % SEASONS) + 1;
            generateFrame();
            document.getElementById("af-status").textContent = "Frame harvested! Advancing to next season.";
          }
        } else if (type === "brood") {
          state.agitation = Math.min(100, state.agitation + 22);
          document.getElementById("af-status").textContent = "Disturbed brood nest! Agitation spiked.";
        }
        updateUI();
      });
      grid.appendChild(btn);
    });
  }

  function updateUI() {
    document.getElementById("af-season").textContent = "Season " + state.season + " / " + SEASONS;
    document.getElementById("af-score").textContent = "Yield: " + state.score;
    document.getElementById("af-flavor").textContent = "Flavor: " + state.flavor + "%";
    document.getElementById("af-agit").textContent = state.agitation + "%";
    document.getElementById("af-threat").textContent = state.pestActive ? "WASP AT GATE" : "CLEAR";
    renderGrid();
  }

  function puffSmoker() {
    state.agitation = Math.max(0, state.agitation - 25);
    if (state.agitation === 0) {
      state.flavor = Math.max(40, state.flavor - 10);
      document.getElementById("af-status").textContent = "Over-smoked! Honey flavor degraded.";
    } else {
      document.getElementById("af-status").textContent = "Gentle smoke calmed the colony.";
    }
    updateUI();
  }

  function swatPest() {
    if (state.pestActive) {
      state.pestActive = false;
      state.score += 40;
      document.getElementById("af-status").textContent = "Gate pest repelled!";
    }
    updateUI();
  }

  function init() {
    generateFrame();
    updateUI();

    document.getElementById("af-smoke-btn").addEventListener("click", puffSmoker);
    document.getElementById("af-swat-btn").addEventListener("click", swatPest);

    var modal = document.getElementById("af-help-modal");
    document.getElementById("af-help-btn").addEventListener("click", function () {
      modal.hidden = false;
    });
    document.getElementById("af-close-help").addEventListener("click", function () {
      modal.hidden = true;
    });

    window.addEventListener("keydown", function (e) {
      if (e.key === "s" || e.key === "S") puffSmoker();
      else if (e.key === "d" || e.key === "D") swatPest();
    });

    setInterval(function () {
      if (Math.random() < 0.25) state.pestActive = true;
      if (state.pestActive) state.agitation = Math.min(100, state.agitation + 3);
      updateUI();
    }, 2500);
  }

  init();
})();


/* Unified Mobile Touch/Pointer Controls & Safe-Area HUD (#4621: Apiary Frame) */
(function initMobileTouchController_4621() {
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
    if (document.getElementById("av-touch-hud-4621")) return;
    hudEl = document.createElement("div");
    hudEl.id = "av-touch-hud-4621";
    hudEl.className = "av-touch-hud" + (isCoarsePointer() ? " is-visible" : "");
    hudEl.setAttribute("role", "group");
    hudEl.setAttribute("aria-label", "Touch game controls for Apiary Frame");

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

  window.__avTouchController_4621 = {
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
