(() => {
  'use strict';

  const canvas = document.getElementById('braidCanvas');
  const ctx = canvas.getContext('2d');
  const stageEl = document.getElementById('stageDisplay');
  const crossEl = document.getElementById('crossDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const statusEl = document.getElementById('statusBanner');
  const swapBtn = document.getElementById('swapBtn');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  const W = canvas.width;
  const H = canvas.height;
  const CX = W / 2;
  const CY = H / 2;

  let stage = 1;
  let crossings = 0;
  let score = 0;
  let gateState = 'OVER';
  let expectedState = 'OVER';
  let angle = 0;
  let rafId = null;
  let lastTime = performance.now();

  function updateHud() {
    stageEl.textContent = `${stage} / 10`;
    crossEl.textContent = `${crossings} / 10`;
    scoreEl.textContent = String(score);
  }

  function flipGate() {
    gateState = gateState === 'OVER' ? 'UNDER' : 'OVER';
    if (gateState === expectedState) {
      crossings += 1;
      score += 80 + stage * 10;
      expectedState = expectedState === 'OVER' ? 'UNDER' : 'OVER';
      if (crossings >= 10) {
        crossings = 0;
        stage = stage >= 10 ? 1 : stage + 1;
        statusEl.textContent = `Sheath complete! Starting stage ${stage}. Next gate: ${expectedState}.`;
      } else {
        statusEl.textContent = `Clean braid crossing! Next required: ${expectedState}.`;
      }
    } else {
      score = Math.max(0, score - 20);
      statusEl.textContent = `Tangle warning! Need ${expectedState} crossing next.`;
    }
    updateHud();
  }

  function render(dt) {
    angle += dt * (1.8 + stage * 0.22);
    ctx.clearRect(0, 0, W, H);

    // Figure-8 horn-gear tracks
    ctx.strokeStyle = '#312e81';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(CX - 130, CY, 110, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(CX + 130, CY, 110, 0, Math.PI * 2);
    ctx.stroke();

    // Central crossing gate
    ctx.fillStyle = gateState === expectedState ? '#4ade80' : '#f59e0b';
    ctx.beginPath();
    ctx.arc(CX, CY, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#09090b';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(gateState, CX, CY);

    // Bobbin carriers
    const b1x = CX - 130 + Math.cos(angle) * 110;
    const b1y = CY + Math.sin(angle) * 110;
    const b2x = CX + 130 - Math.cos(angle) * 110;
    const b2y = CY - Math.sin(angle) * 110;

    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(b1x, b1y, 16, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.arc(b2x, b2y, 16, 0, Math.PI * 2);
    ctx.fill();

    // Indicator label
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText(`Next Required: ${expectedState}`, CX, 55);
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    render(dt);
    rafId = requestAnimationFrame(loop);
  }

  swapBtn.addEventListener('click', flipGate);
  resetBtn.addEventListener('click', () => { stage = 1; crossings = 0; score = 0; gateState = 'OVER'; expectedState = 'OVER'; updateHud(); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); flipGate(); }
    if (e.key === 'Escape') helpModal.classList.add('hidden');
  });
  window.addEventListener('message', (e) => {
    if (e.data && e.data.type === 'ARCADEVERSE_TEARDOWN' && rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  });

  updateHud();
  rafId = requestAnimationFrame(loop);
})();


/* Unified Mobile Touch/Pointer Controls & Safe-Area HUD (#4631: Braid Maypole) */
(function initMobileTouchController_4631() {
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
    if (document.getElementById("av-touch-hud-4631")) return;
    hudEl = document.createElement("div");
    hudEl.id = "av-touch-hud-4631";
    hudEl.className = "av-touch-hud" + (isCoarsePointer() ? " is-visible" : "");
    hudEl.setAttribute("role", "group");
    hudEl.setAttribute("aria-label", "Touch game controls for Braid Maypole");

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
