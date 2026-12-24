(function () {
  'use strict';

  const COMMISSIONS = [
    { name: 'St. Jude Chapel', baseNominal: 465, targetNominal: 440.0 },
    { name: 'Oakridge Abbey', baseNominal: 420, targetNominal: 392.0 },
    { name: 'Westminster Small', baseNominal: 555, targetNominal: 523.25 },
    { name: 'Canterbury Tenor', baseNominal: 365, targetNominal: 329.63 },
    { name: 'York Minster', baseNominal: 318, targetNominal: 293.66 },
    { name: 'Chartres Bourdon', baseNominal: 285, targetNominal: 261.63 },
    { name: 'Salisbury Chime', baseNominal: 515, targetNominal: 493.88 },
    { name: 'Durham Spire', baseNominal: 372, targetNominal: 349.23 },
    { name: 'Notre-Dame Gabriel', baseNominal: 245, targetNominal: 220.0 },
    { name: 'Grand Cathedral', baseNominal: 215, targetNominal: 196.0 }
  ];

  const canvas = document.getElementById('foundry-canvas');
  const ctx = canvas.getContext('2d');
  const pourSlider = document.getElementById('pour-slider');
  const shaveSlider = document.getElementById('shave-slider');
  const commissionLabel = document.getElementById('commission-label');
  const targetFreqEl = document.getElementById('target-freq');
  const currentFreqEl = document.getElementById('current-freq');
  const feedbackMsg = document.getElementById('feedback-msg');
  const helpModal = document.getElementById('help-modal');

  let idx = 0;
  let audioCtx = null;
  if (typeof window !== 'undefined') {
    window.addEventListener('message', (e) => {
      if (e.data && e.data.type === 'ARCADEVERSE_TEARDOWN') {
        if (audioCtx && audioCtx.state !== 'closed') {
          try { audioCtx.close(); } catch (_) {}
        }
        audioCtx = null;
      }
    });
  }

  function getNominalFreq() {
    const c = COMMISSIONS[idx];
    const shave = parseFloat(shaveSlider.value);
    return Math.max(80, c.baseNominal - shave * 2.5);
  }

  function strikeBellAudio(nominal) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!audioCtx) audioCtx = new AC();
    if (audioCtx.state === 'suspended') audioCtx.resume();

    // Hum (0.25x), Prime (0.5x), Tierce (0.6x), Quint (0.75x), Nominal (1.0x)
    const ratios = [0.25, 0.5, 0.6, 0.75, 1.0];
    const gains = [0.18, 0.22, 0.14, 0.12, 0.25];
    const now = audioCtx.currentTime;

    ratios.forEach(function (r, i) {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(nominal * r, now);
      gain.gain.setValueAtTime(gains[i], now);
      gain.gain.exponentialRampToValueAtTime(0.0005, now + 1.8);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + 1.85);
    });
  }

  function render() {
    const c = COMMISSIONS[idx];
    const nominal = getNominalFreq();
    const shave = parseFloat(shaveSlider.value);
    const pour = parseFloat(pourSlider.value);

    commissionLabel.textContent = 'Commission ' + (idx + 1) + ' / ' + COMMISSIONS.length + ' (' + c.name + ')';
    targetFreqEl.textContent = 'Target Nominal: ' + c.targetNominal.toFixed(1) + ' Hz';
    currentFreqEl.textContent = 'Current: ' + nominal.toFixed(1) + ' Hz';

    ctx.fillStyle = '#100b08';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Draw bell cross-section profile
    const cx = canvas.width * 0.5;
    const baseY = 320;
    const thickness = Math.max(8, 28 - shave);

    ctx.fillStyle = '#cd7f32';
    ctx.beginPath();
    ctx.moveTo(cx - 110, baseY);
    ctx.quadraticCurveTo(cx - 80, 140, cx - 45, 90);
    ctx.lineTo(cx + 45, 90);
    ctx.quadraticCurveTo(cx + 80, 140, cx + 110, baseY);
    ctx.lineTo(cx + 110 - thickness, baseY);
    ctx.quadraticCurveTo(cx + 80 - thickness, 145, cx + 45 - thickness * 0.6, 105);
    ctx.lineTo(cx - 45 + thickness * 0.6, 105);
    ctx.quadraticCurveTo(cx - 80 + thickness, 145, cx - 110 + thickness, baseY);
    ctx.closePath();
    ctx.fill();

    // Draw pour stress bar
    ctx.fillStyle = '#2b2017';
    ctx.fillRect(40, 355, 200, 14);
    ctx.fillStyle = pour > 80 ? '#f7768e' : '#e09f3e';
    ctx.fillRect(40, 355, pour * 2, 14);
  }

  shaveSlider.addEventListener('input', render);
  pourSlider.addEventListener('input', render);

  document.getElementById('strike-btn').addEventListener('click', function () {
    strikeBellAudio(getNominalFreq());
  });

  document.getElementById('deliver-btn').addEventListener('click', function () {
    const c = COMMISSIONS[idx];
    const err = Math.abs(getNominalFreq() - c.targetNominal);
    if (err <= 4.0) {
      feedbackMsg.textContent = 'Commission delivered! Nominal error: ' + err.toFixed(1) + ' Hz.';
      idx = (idx + 1) % COMMISSIONS.length;
      shaveSlider.value = '0';
      render();
    } else {
      feedbackMsg.textContent = 'Out of tune by ' + err.toFixed(1) + ' Hz. Keep shaving the sound-bow.';
    }
  });

  document.getElementById('help-btn').addEventListener('click', function () {
    helpModal.classList.remove('hidden');
  });

  document.getElementById('close-help').addEventListener('click', function () {
    helpModal.classList.add('hidden');
  });

  render();
})();


/* HiDPI DevicePixelRatio Canvas Scaling & ResizeObserver Manager (#4613: Bell Foundry) */
(function initHiDpiViewportManager_4613() {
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
    if (document.getElementById("av-vp-badge-4613")) return;
    badgeEl = document.createElement("div");
    badgeEl.id = "av-vp-badge-4613";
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

  window.__avViewportManager_4613 = {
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
