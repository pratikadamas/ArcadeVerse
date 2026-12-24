'use strict';

(() => {
  const canvas = document.getElementById('bd-canvas');
  const ctx = canvas.getContext('2d');
  const hudLvl = document.getElementById('hud-lvl');
  const hudDepth = document.getElementById('hud-depth');
  const hudBal = document.getElementById('hud-bal');
  const hudSamp = document.getElementById('hud-samp');
  const banner = document.getElementById('bd-banner');
  const modal = document.getElementById('bd-modal');

  const keys = {};
  let lvlIdx = 0;
  let sub = { x: 450, y: 60, vx: 0, vy: 0, ballast: 100 };
  let samples = [];
  let finished = false;

  function loadLevel(idx) {
    lvlIdx = (idx + 10) % 10;
    sub = { x: 450, y: 60, vx: 0, vy: 0, ballast: 100 };
    samples = [
      { x: 200 + (lvlIdx * 43) % 150, y: 340, got: false },
      { x: 450, y: 440, got: false },
      { x: 700 - (lvlIdx * 37) % 150, y: 360, got: false }
    ];
    finished = false;
    banner.classList.add('hidden');
  }

  function dropBallast() {
    if (finished || sub.ballast <= 0) return;
    sub.ballast = Math.max(0, sub.ballast - 10);
    sub.vy -= 55;
  }

  function update(dt) {
    if (finished) return;
    if (keys['KeyA'] || keys['ArrowLeft']) sub.vx -= 140 * dt;
    if (keys['KeyD'] || keys['ArrowRight']) sub.vx += 140 * dt;
    if (keys['KeyS'] || keys['ArrowDown']) sub.vy += 80 * dt;
    if (keys['KeyW'] || keys['ArrowUp']) sub.vy -= 60 * dt;

    // Depth-dependent hull compression increases downward pull slightly
    const buoyancy = (100 - sub.ballast) * 0.45 - 25 - (sub.y / 520) * 12;
    sub.vy -= buoyancy * dt;
    sub.vx *= Math.exp(-2.2 * dt);
    sub.vy *= Math.exp(-1.5 * dt);

    sub.x = Math.max(24, Math.min(canvas.width - 24, sub.x + sub.vx * dt));
    sub.y = Math.max(30, Math.min(canvas.height - 24, sub.y + sub.vy * dt));

    for (const s of samples) {
      if (!s.got && Math.hypot(sub.x - s.x, sub.y - s.y) < 26) s.got = true;
    }

    const got = samples.filter(s => s.got).length;
    hudLvl.textContent = `${lvlIdx + 1} / 10`;
    hudDepth.textContent = `${Math.round(sub.y * 20)} m`;
    hudBal.textContent = `${Math.round(sub.ballast)}%`;
    hudSamp.textContent = `${got} / 3`;

    if (got === 3 && sub.y <= 65) {
      finished = true;
      banner.innerHTML = `<div>Trench ${lvlIdx + 1} Surveyed!</div><div style="font-size:0.95rem;color:#e2e8f0">Click Next Trench</div>`;
      banner.classList.remove('hidden');
    }
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Floodlight cone
    ctx.fillStyle = 'rgba(56, 189, 248, 0.12)';
    ctx.beginPath();
    ctx.arc(sub.x, sub.y, 130, 0, Math.PI * 2);
    ctx.fill();

    // Samples
    for (const s of samples) {
      if (s.got) continue;
      ctx.fillStyle = '#4ade80';
      ctx.beginPath(); ctx.arc(s.x, s.y, 9, 0, Math.PI * 2); ctx.fill();
    }

    // Bathyscaphe
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(sub.x - 18, sub.y - 14, 36, 12);
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath(); ctx.arc(sub.x, sub.y + 6, 10, 0, Math.PI * 2); ctx.fill();
  }

  window.addEventListener('keydown', e => {
    keys[e.code] = true;
    if (e.code === 'Space') { dropBallast(); e.preventDefault(); }
    if (e.code === 'KeyR') loadLevel(lvlIdx);
    if (e.code === 'KeyH') modal.classList.toggle('hidden');
  });
  window.addEventListener('keyup', e => { keys[e.code] = false; });

  document.getElementById('btn-prev').addEventListener('click', () => loadLevel(lvlIdx - 1));
  document.getElementById('btn-next').addEventListener('click', () => loadLevel(lvlIdx + 1));
  document.getElementById('btn-drop').addEventListener('click', dropBallast);
  document.getElementById('btn-reset').addEventListener('click', () => loadLevel(lvlIdx));
  document.getElementById('btn-help').addEventListener('click', () => modal.classList.remove('hidden'));
  document.getElementById('btn-close-help').addEventListener('click', () => modal.classList.add('hidden'));

  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    draw();
    requestAnimationFrame(loop);
  }

  loadLevel(0);
  requestAnimationFrame(loop);
})();


/* HiDPI DevicePixelRatio Canvas Scaling & ResizeObserver Manager (#4609: Bathyscaphe Dive) */
(function initHiDpiViewportManager_4609() {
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
    if (document.getElementById("av-vp-badge-4609")) return;
    badgeEl = document.createElement("div");
    badgeEl.id = "av-vp-badge-4609";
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

  window.__avViewportManager_4609 = {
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
