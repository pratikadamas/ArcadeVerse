(function () {
  'use strict';

  const TUNES = [
    'Carousel Waltz', 'Harbor Hornpipe', 'Steam Polka', 'Fairground March', 'Riverboat Reel',
    'Brass Fanfare', 'Clockwork Minuet', 'Pier Promenade', 'Calliope Jig', 'Grand Finale'
  ];

  const canvas = document.getElementById('organ-canvas');
  const ctx = canvas.getContext('2d');
  const tuneLabel = document.getElementById('tune-label');
  const chestLabel = document.getElementById('chest-label');
  const feedbackMsg = document.getElementById('feedback-msg');
  const helpModal = document.getElementById('help-modal');

  let idx = 0;
  let pressure = 80;
  let noteStep = 0;

  function render() {
    tuneLabel.textContent = 'Tune ' + (idx + 1) + ' / ' + TUNES.length + ' (' + TUNES[idx] + ')';
    chestLabel.textContent = 'Windchest: ' + pressure + '%';

    ctx.fillStyle = '#0e0a06';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    for (let i = 0; i < 8; i++) {
      const h = 160 - i * 12;
      ctx.fillStyle = i === noteStep ? '#f0883e' : '#d4af37';
      ctx.fillRect(140 + i * 64, 240 - h, 36, h);
    }
  }

  document.getElementById('pump-btn').addEventListener('click', function () {
    pressure = Math.min(100, pressure + 25);
    render();
  });

  document.getElementById('play-btn').addEventListener('click', function () {
    if (pressure < 20) {
      feedbackMsg.textContent = 'Windchest empty! Pump bellows first.';
      return;
    }
    pressure = Math.max(0, pressure - 15);
    noteStep = (noteStep + 1) % 8;
    if (noteStep === 0) {
      feedbackMsg.textContent = 'Tune complete! Advancing to next calliope tune.';
      idx = (idx + 1) % TUNES.length;
    }
    render();
  });

  document.getElementById('help-btn').addEventListener('click', function () {
    helpModal.classList.remove('hidden');
  });
  document.getElementById('close-help').addEventListener('click', function () {
    helpModal.classList.add('hidden');
  });

  render();
})();


/* HiDPI DevicePixelRatio Canvas Scaling & ResizeObserver Manager (#4616: Bellows Organ) */
(function initHiDpiViewportManager_4616() {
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
    if (document.getElementById("av-vp-badge-4616")) return;
    badgeEl = document.createElement("div");
    badgeEl.id = "av-vp-badge-4616";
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

  window.__avViewportManager_4616 = {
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
