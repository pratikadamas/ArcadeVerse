(() => {
  const canvas = document.getElementById('ocean-canvas');
  const ctx = canvas.getContext('2d');

  const PATROLS = Array.from({ length: 12 }, (_, i) => ({
    thermocline: 90 + ((i * 23) % 140),
    targetDepth: 160 + ((i * 31) % 190)
  }));

  const state = {
    patrolIdx: 0,
    probes: 6,
    score: 0,
    xbtDropped: false,
    arrayDepth: 120,
    found: false
  };

  const el = {
    patrolLabel: document.getElementById('patrol-label'),
    probesVal: document.getElementById('probes-val'),
    thermoVal: document.getElementById('thermo-val'),
    scoreVal: document.getElementById('score-val'),
    depthSlider: document.getElementById('depth-slider'),
    depthReadout: document.getElementById('depth-readout'),
    btnDrop: document.getElementById('btn-drop'),
    btnPing: document.getElementById('btn-ping'),
    btnReset: document.getElementById('btn-reset'),
    btnNext: document.getElementById('btn-next'),
    statusBanner: document.getElementById('status-banner'),
    helpModal: document.getElementById('help-modal'),
    btnHelp: document.getElementById('btn-help'),
    btnCloseHelp: document.getElementById('btn-close-help')
  };

  function loadPatrol(idx) {
    state.patrolIdx = idx;
    state.xbtDropped = false;
    state.found = false;
    el.btnNext.disabled = true;
    el.statusBanner.className = 'status-banner';
    el.statusBanner.textContent = 'Drop an XBT probe to map the thermocline, then ping below it.';
    updateHUD();
  }

  function updateHUD() {
    const p = PATROLS[state.patrolIdx];
    el.patrolLabel.textContent = `${state.patrolIdx + 1} / ${PATROLS.length}`;
    el.probesVal.textContent = `${state.probes}`;
    el.thermoVal.textContent = state.xbtDropped ? `${p.thermocline} m` : '-- m';
    el.scoreVal.textContent = `${state.score}`;
    el.depthReadout.textContent = `${state.arrayDepth}`;
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const p = PATROLS[state.patrolIdx];
    const thermoY = (p.thermocline / 400) * canvas.height;
    const arrayY = (state.arrayDepth / 400) * canvas.height;
    const targetY = (p.targetDepth / 400) * canvas.height;

    // Ocean gradient
    const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
    grad.addColorStop(0, '#0c4a6e');
    grad.addColorStop(1, '#020617');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Thermocline band if mapped
    if (state.xbtDropped) {
      ctx.fillStyle = 'rgba(34, 211, 238, 0.16)';
      ctx.fillRect(0, thermoY - 12, canvas.width, 24);
      ctx.strokeStyle = '#22d3ee';
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(0, thermoY);
      ctx.lineTo(canvas.width, thermoY);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Towed array
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(120, 0);
    ctx.lineTo(180, arrayY);
    ctx.stroke();

    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(180, arrayY, 7, 0, Math.PI * 2);
    ctx.fill();

    if (state.found) {
      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.ellipse(540, targetY, 26, 9, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    requestAnimationFrame(draw);
  }

  el.btnDrop.addEventListener('click', () => {
    if (state.probes <= 0 || state.xbtDropped) return;
    state.probes -= 1;
    state.xbtDropped = true;
    el.statusBanner.textContent = `Thermocline mapped at ${PATROLS[state.patrolIdx].thermocline}m. Lower array and ping!`;
    updateHUD();
  });

  el.depthSlider.addEventListener('input', (e) => {
    state.arrayDepth = Number(e.target.value);
    updateHUD();
  });

  el.btnPing.addEventListener('click', () => {
    if (state.found) return;
    const p = PATROLS[state.patrolIdx];
    const diff = Math.abs(state.arrayDepth - p.targetDepth);
    if (diff <= 45) {
      state.found = true;
      state.score += 150;
      el.statusBanner.className = 'status-banner ok';
      el.statusBanner.textContent = `Contact locked at ${p.targetDepth}m! +150 pts.`;
      el.btnNext.disabled = state.patrolIdx >= PATROLS.length - 1;
    } else {
      el.statusBanner.className = 'status-banner bad';
      el.statusBanner.textContent = state.arrayDepth < p.targetDepth
        ? 'No return — try deeper!'
        : 'No return — try shallower!';
    }
    updateHUD();
  });

  el.btnReset.addEventListener('click', () => {
    state.probes = 6;
    state.score = 0;
    loadPatrol(0);
  });
  el.btnNext.addEventListener('click', () => {
    if (state.patrolIdx < PATROLS.length - 1) loadPatrol(state.patrolIdx + 1);
  });
  el.btnHelp.addEventListener('click', () => el.helpModal.classList.remove('hidden'));
  el.btnCloseHelp.addEventListener('click', () => el.helpModal.classList.add('hidden'));

  loadPatrol(0);
  requestAnimationFrame(draw);
})();


/* HiDPI DevicePixelRatio Canvas Scaling & ResizeObserver Manager (#4610: Bathytherm Drop) */
(function initHiDpiViewportManager_4610() {
  if (typeof window === "undefined" || typeof document === "undefined") return;

  const MIN_DPR = 1;
  const MAX_DPR = 3;
  const observers = [];
  const canvasStates = new WeakMap();
  let rafId = 0;
  let debounceTimer = 0;
  let destroyed = false;
  let badgeEl = null;

  function getClampedDpr() {
    const raw = Number(window.devicePixelRatio || 1);
    if (!Number.isFinite(raw) || raw < MIN_DPR) return MIN_DPR;
    return Math.min(raw, MAX_DPR);
  }

  function snapPx(value) {
    return Math.round(Number(value || 0)) + 0.5;
  }

  function crispLineWidth(logicalWidth, dpr) {
    const scale = Math.max(MIN_DPR, Number(dpr || getClampedDpr()));
    return Math.max(1 / scale, Number(logicalWidth || 1));
  }

  function computeFittedRect(containerW, containerH, logicalW, logicalH) {
    if (containerW <= 0 || containerH <= 0 || logicalW <= 0 || logicalH <= 0) {
      return { width: 0, height: 0, offsetX: 0, offsetY: 0, scale: 1 };
    }
    const scale = Math.min(containerW / logicalW, containerH / logicalH);
    const width = Math.max(1, Math.round(logicalW * scale));
    const height = Math.max(1, Math.round(logicalH * scale));
    const offsetX = Math.round((containerW - width) / 2);
    const offsetY = Math.round((containerH - height) / 2);
    return { width, height, offsetX, offsetY, scale };
  }

  function cssToWorld(canvas, clientX, clientY) {
    if (!canvas || typeof canvas.getBoundingClientRect !== "function") {
      return { x: clientX, y: clientY };
    }
    const rect = canvas.getBoundingClientRect();
    const state = canvasStates.get(canvas);
    const logicalW = state ? state.logicalW : (rect.width || 1);
    const logicalH = state ? state.logicalH : (rect.height || 1);
    const sx = rect.width > 0 ? logicalW / rect.width : 1;
    const sy = rect.height > 0 ? logicalH / rect.height : 1;
    return {
      x: (clientX - rect.left) * sx,
      y: (clientY - rect.top) * sy,
    };
  }

  function worldToCss(canvas, worldX, worldY) {
    if (!canvas || typeof canvas.getBoundingClientRect !== "function") {
      return { x: worldX, y: worldY };
    }
    const rect = canvas.getBoundingClientRect();
    const state = canvasStates.get(canvas);
    const logicalW = state ? state.logicalW : (rect.width || 1);
    const logicalH = state ? state.logicalH : (rect.height || 1);
    const sx = logicalW > 0 ? rect.width / logicalW : 1;
    const sy = logicalH > 0 ? rect.height / logicalH : 1;
    return {
      x: rect.left + worldX * sx,
      y: rect.top + worldY * sy,
    };
  }

  function scaleSingleCanvas(canvas, dpr) {
    if (!canvas || typeof canvas.getBoundingClientRect !== "function") return null;
    const rect = canvas.getBoundingClientRect();
    const cssW = Math.round(rect.width || canvas.clientWidth || 0);
    const cssH = Math.round(rect.height || canvas.clientHeight || 0);
    if (cssW <= 0 || cssH <= 0) return null;

    let state = canvasStates.get(canvas);
    if (!state) {
      state = {
        logicalW: canvas.width > 0 ? canvas.width : cssW,
        logicalH: canvas.height > 0 ? canvas.height : cssH,
      };
      canvasStates.set(canvas, state);
    }

    const fit = computeFittedRect(cssW, cssH, state.logicalW, state.logicalH);
    const backingW = Math.max(1, Math.round(cssW * dpr));
    const backingH = Math.max(1, Math.round(cssH * dpr));

    if (canvas.width !== backingW || canvas.height !== backingH) {
      canvas.width = backingW;
      canvas.height = backingH;
    }

    const ctx = typeof canvas.getContext === "function" ? canvas.getContext("2d") : null;
    if (ctx && typeof ctx.setTransform === "function") {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    return { cssW, cssH, backingW, backingH, dpr, fit };
  }

  function updateBadge(dpr, primary) {
    if (!badgeEl) return;
    if (!primary) {
      badgeEl.textContent = "DPR " + dpr.toFixed(1) + "x";
      return;
    }
    badgeEl.textContent = primary.backingW + "x" + primary.backingH + " @ " + dpr.toFixed(1) + "x";
  }

  function syncAllCanvases() {
    if (destroyed) return;
    const dpr = getClampedDpr();
    const canvases = document.querySelectorAll("canvas");
    let primary = null;
    for (let i = 0; i < canvases.length; i += 1) {
      const info = scaleSingleCanvas(canvases[i], dpr);
      if (info && !primary) primary = info;
    }
    updateBadge(dpr, primary);
  }

  function scheduleSync() {
    if (destroyed) return;
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = window.setTimeout(function () {
      debounceTimer = 0;
      if (rafId || destroyed) return;
      const raf = typeof requestAnimationFrame === "function"
        ? requestAnimationFrame
        : function (cb) { return setTimeout(cb, 16); };
      rafId = raf(function () {
        rafId = 0;
        syncAllCanvases();
      });
    }, 50);
  }

  function attachObservers() {
    if (typeof ResizeObserver !== "function") return;
    const canvases = document.querySelectorAll("canvas");
    for (let i = 0; i < canvases.length; i += 1) {
      const target = canvases[i].parentElement || canvases[i];
      const ro = new ResizeObserver(function () {
        scheduleSync();
      });
      ro.observe(target);
      observers.push(ro);
    }
  }

  function createBadge() {
    if (document.getElementById("av-vp-badge-4610")) return;
    badgeEl = document.createElement("div");
    badgeEl.id = "av-vp-badge-4610";
    badgeEl.className = "av-viewport-badge";
    badgeEl.setAttribute("aria-hidden", "true");
    document.body.appendChild(badgeEl);
  }

  function onMessage(event) {
    const type = event && event.data && event.data.type;
    if (type === "AV_RESIZE") {
      scheduleSync();
    } else if (type === "ARCADEVERSE_TEARDOWN") {
      teardown();
    }
  }

  function teardown() {
    destroyed = true;
    if (debounceTimer) clearTimeout(debounceTimer);
    if (rafId) {
      if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(rafId);
      else clearTimeout(rafId);
      rafId = 0;
    }
    while (observers.length > 0) {
      const ro = observers.pop();
      if (ro && typeof ro.disconnect === "function") ro.disconnect();
    }
    window.removeEventListener("orientationchange", scheduleSync);
    window.removeEventListener("resize", scheduleSync);
    window.removeEventListener("message", onMessage);
    window.removeEventListener("beforeunload", teardown);
    if (badgeEl && badgeEl.parentNode) badgeEl.parentNode.removeChild(badgeEl);
  }

  function init() {
    if (destroyed) return;
    createBadge();
    syncAllCanvases();
    attachObservers();
    window.addEventListener("orientationchange", scheduleSync);
    window.addEventListener("resize", scheduleSync, { passive: true });
    window.addEventListener("message", onMessage);
    window.addEventListener("beforeunload", teardown, { once: true });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }

  window.__avViewportManager_4610 = {
    getClampedDpr: getClampedDpr,
    snapPx: snapPx,
    crispLineWidth: crispLineWidth,
    computeFittedRect: computeFittedRect,
    cssToWorld: cssToWorld,
    worldToCss: worldToCss,
    syncAllCanvases: syncAllCanvases,
    teardown: teardown,
  };
})();
