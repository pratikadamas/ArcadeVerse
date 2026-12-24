(() => {
  const canvas = document.getElementById('furnace-canvas');
  const ctx = canvas.getContext('2d');

  const CAMPAIGNS = Array.from({ length: 12 }, (_, i) => ({
    targetIron: 80 + i * 25
  }));

  const state = {
    campIdx: 0,
    temp: 1480,
    blast: 65,
    ironPool: 25,
    ironTapped: 0,
    slag: 20,
    layers: ['coke', 'ore', 'flux', 'coke', 'ore'],
    lastTime: performance.now()
  };

  const el = {
    campLabel: document.getElementById('camp-label'),
    tempVal: document.getElementById('temp-val'),
    ironVal: document.getElementById('iron-val'),
    slagVal: document.getElementById('slag-val'),
    blastSlider: document.getElementById('blast-slider'),
    blastReadout: document.getElementById('blast-readout'),
    btnCoke: document.getElementById('btn-coke'),
    btnOre: document.getElementById('btn-ore'),
    btnFlux: document.getElementById('btn-flux'),
    btnTapSlag: document.getElementById('btn-tap-slag'),
    btnTapIron: document.getElementById('btn-tap-iron'),
    btnReset: document.getElementById('btn-reset'),
    btnNext: document.getElementById('btn-next'),
    statusBanner: document.getElementById('status-banner'),
    helpModal: document.getElementById('help-modal'),
    btnHelp: document.getElementById('btn-help'),
    btnCloseHelp: document.getElementById('btn-close-help')
  };

  function loadCampaign(idx) {
    state.campIdx = idx;
    state.temp = 1480;
    state.ironPool = 25;
    state.ironTapped = 0;
    state.slag = 20;
    el.btnNext.disabled = true;
    el.statusBanner.className = 'status-banner';
    el.statusBanner.textContent = `Target: Tap ${CAMPAIGNS[idx].targetIron}t pig iron.`;
    updateHUD();
  }

  function updateHUD() {
    el.campLabel.textContent = `${state.campIdx + 1} / ${CAMPAIGNS.length}`;
    el.tempVal.textContent = `${Math.round(state.temp)} C`;
    el.ironVal.textContent = `${Math.round(state.ironTapped)} / ${CAMPAIGNS[state.campIdx].targetIron} t`;
    el.slagVal.textContent = `${Math.round(state.slag)}%`;
    el.blastReadout.textContent = `${state.blast}`;
  }

  function charge(type) {
    state.layers.push(type);
    if (state.layers.length > 8) state.layers.shift();
    if (type === 'coke') state.temp += 35;
    if (type === 'ore') state.ironPool += 15;
    if (type === 'flux') state.slag = Math.max(0, state.slag - 8);
  }

  function step(dt) {
    state.temp += ((state.blast - 60) * 0.65) * dt;
    state.temp = Math.max(1100, Math.min(1800, state.temp));
    if (state.temp >= 1350) {
      state.ironPool = Math.min(100, state.ironPool + dt * 2.2);
      state.slag = Math.min(100, state.slag + dt * 2.8);
    }
    updateHUD();
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const cx = canvas.width / 2;

    // Furnace shaft
    ctx.fillStyle = '#292524';
    ctx.strokeStyle = '#78716c';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx - 80, 40);
    ctx.lineTo(cx + 80, 40);
    ctx.lineTo(cx + 130, 300);
    ctx.lineTo(cx + 100, 420);
    ctx.lineTo(cx - 100, 420);
    ctx.lineTo(cx - 130, 300);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Burden layers
    const colors = { coke: '#1c1917', ore: '#b91c1c', flux: '#d6d3d1' };
    state.layers.forEach((l, i) => {
      const y = 70 + i * 24;
      ctx.fillStyle = colors[l];
      ctx.fillRect(cx - 70, y, 140, 18);
    });

    // Molten iron & slag hearth
    ctx.fillStyle = '#f97316';
    ctx.fillRect(cx - 96, 416 - state.ironPool * 0.7, 192, state.ironPool * 0.7);
    ctx.fillStyle = '#eab308';
    ctx.fillRect(cx - 96, 416 - state.ironPool * 0.7 - state.slag * 0.4, 192, state.slag * 0.4);

    requestAnimationFrame(draw);
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - state.lastTime) / 1000);
    state.lastTime = now;
    step(dt);
    requestAnimationFrame(loop);
  }

  el.btnCoke.addEventListener('click', () => charge('coke'));
  el.btnOre.addEventListener('click', () => charge('ore'));
  el.btnFlux.addEventListener('click', () => charge('flux'));
  el.blastSlider.addEventListener('input', (e) => { state.blast = Number(e.target.value); });
  el.btnTapSlag.addEventListener('click', () => { state.slag = 0; });
  el.btnTapIron.addEventListener('click', () => {
    if (state.ironPool < 10) return;
    state.ironTapped += state.ironPool;
    state.ironPool = 0;
    if (state.ironTapped >= CAMPAIGNS[state.campIdx].targetIron) {
      el.statusBanner.className = 'status-banner ok';
      el.statusBanner.textContent = 'Campaign tonnage achieved! Proceed to next campaign.';
      el.btnNext.disabled = state.campIdx >= CAMPAIGNS.length - 1;
    }
    updateHUD();
  });

  el.btnReset.addEventListener('click', () => loadCampaign(0));
  el.btnNext.addEventListener('click', () => {
    if (state.campIdx < CAMPAIGNS.length - 1) loadCampaign(state.campIdx + 1);
  });
  el.btnHelp.addEventListener('click', () => el.helpModal.classList.remove('hidden'));
  el.btnCloseHelp.addEventListener('click', () => el.helpModal.classList.add('hidden'));

  loadCampaign(0);
  requestAnimationFrame(draw);
  requestAnimationFrame(loop);
})();


/* Unified Mobile Touch/Pointer Controls & Safe-Area HUD (#4625: Blast Furnace) */
(function initMobileTouchController_4625() {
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
    if (document.getElementById("av-touch-hud-4625")) return;
    hudEl = document.createElement("div");
    hudEl.id = "av-touch-hud-4625";
    hudEl.className = "av-touch-hud" + (isCoarsePointer() ? " is-visible" : "");
    hudEl.setAttribute("role", "group");
    hudEl.setAttribute("aria-label", "Touch game controls for Blast Furnace");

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

  window.__avTouchController_4625 = {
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
