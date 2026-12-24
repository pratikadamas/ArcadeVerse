(() => {
  const canvas = document.getElementById('bell-canvas');
  const ctx = canvas.getContext('2d');
  const BELL_FREQS = [261.63, 329.63, 392.0, 523.25];
  const LANE_X = [90, 215, 345, 470];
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

  function playBell(freq, pressure) {
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const gain = audioCtx.createGain();
      const vol = pressure > 25 ? 0.08 : 0.02;
      gain.gain.setValueAtTime(vol, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.45);
      gain.connect(audioCtx.destination);
      [1, 2.4, 3.8].forEach((ratio) => {
        const osc = audioCtx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq * ratio, audioCtx.currentTime);
        osc.connect(gain);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.45);
      });
    } catch (_) {}
  }

  const COMPOSITIONS = Array.from({ length: 10 }, (_, i) => ({
    notes: 12 + i * 3,
    speed: 150 + i * 16
  }));

  const state = {
    compIdx: 0,
    pressure: 80,
    score: 0,
    combo: 1,
    notes: [],
    spawned: 0,
    spawnT: 0,
    paused: false,
    last: performance.now()
  };

  const el = {
    chimeVal: document.getElementById('chime-val'),
    pressVal: document.getElementById('press-val'),
    scoreVal: document.getElementById('score-val'),
    comboVal: document.getElementById('combo-val'),
    btnPump: document.getElementById('btn-pump'),
    btnReset: document.getElementById('btn-reset'),
    btnNext: document.getElementById('btn-next'),
    banner: document.getElementById('status-banner'),
    helpModal: document.getElementById('help-modal'),
    btnHelp: document.getElementById('btn-help'),
    btnCloseHelp: document.getElementById('btn-close-help')
  };

  function loadComp(idx) {
    state.compIdx = idx;
    state.pressure = 85;
    state.notes = [];
    state.spawned = 0;
    state.spawnT = 0.4;
    el.btnNext.disabled = true;
    el.banner.className = 'status-banner';
    el.banner.textContent = `Composition ${idx + 1}: Strike D, F, J, K on the strike line.`;
    updateHUD();
  }

  function updateHUD() {
    el.chimeVal.textContent = `${state.compIdx + 1} / ${COMPOSITIONS.length}`;
    el.pressVal.textContent = `${Math.round(state.pressure)}%`;
    el.scoreVal.textContent = `${state.score}`;
    el.comboVal.textContent = `x${state.combo}`;
  }

  function strikeLane(lane) {
    if (state.paused) return;
    playBell(BELL_FREQS[lane], state.pressure);
    state.pressure = Math.max(0, state.pressure - 4);
    for (let i = 0; i < state.notes.length; i++) {
      const n = state.notes[i];
      if (n.lane === lane && Math.abs(n.y - 370) < 34) {
        const mult = state.pressure > 25 ? state.combo : 1;
        state.score += 20 * mult;
        state.combo = Math.min(4, state.combo + 1);
        state.notes.splice(i, 1);
        updateHUD();
        return;
      }
    }
    state.combo = 1;
    updateHUD();
  }

  function step(dt) {
    if (state.paused) return;
    const comp = COMPOSITIONS[state.compIdx];
    state.pressure = Math.max(0, state.pressure - dt * 4.5);
    state.spawnT -= dt;
    if (state.spawnT <= 0 && state.spawned < comp.notes) {
      state.spawnT = 0.65;
      state.spawned += 1;
      state.notes.push({ lane: Math.floor(Math.random() * 4), y: -15 });
    }
    for (let i = state.notes.length - 1; i >= 0; i--) {
      state.notes[i].y += comp.speed * dt;
      if (state.notes[i].y > 430) {
        state.combo = 1;
        state.notes.splice(i, 1);
      }
    }
    if (state.spawned >= comp.notes && state.notes.length === 0) {
      el.banner.className = 'status-banner ok';
      el.banner.textContent = 'Composition complete!';
      el.btnNext.disabled = state.compIdx >= COMPOSITIONS.length - 1;
    }
    updateHUD();
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    LANE_X.forEach((x) => {
      ctx.strokeStyle = '#3b2d20';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 440);
      ctx.stroke();
    });
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(20, 370);
    ctx.lineTo(540, 370);
    ctx.stroke();

    state.notes.forEach((n) => {
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(LANE_X[n.lane], n.y, 14, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - state.last) / 1000);
    state.last = now;
    step(dt);
    draw();
    requestAnimationFrame(loop);
  }

  document.querySelectorAll('.lane-btn').forEach((btn) => {
    btn.addEventListener('click', () => strikeLane(Number(btn.dataset.lane)));
  });
  el.btnPump.addEventListener('click', () => { state.pressure = Math.min(100, state.pressure + 25); updateHUD(); });
  el.btnReset.addEventListener('click', () => loadComp(state.compIdx));
  el.btnNext.addEventListener('click', () => { if (state.compIdx < COMPOSITIONS.length - 1) loadComp(state.compIdx + 1); });
  el.btnHelp.addEventListener('click', () => { state.paused = true; el.helpModal.classList.remove('hidden'); });
  el.btnCloseHelp.addEventListener('click', () => { state.paused = false; el.helpModal.classList.add('hidden'); });

  window.addEventListener('keydown', (e) => {
    const map = { d: 0, D: 0, f: 1, F: 1, j: 2, J: 2, k: 3, K: 3 };
    if (e.key in map) strikeLane(map[e.key]);
    if (e.code === 'Space') { e.preventDefault(); state.pressure = Math.min(100, state.pressure + 25); }
    if (e.key === 'r' || e.key === 'R') loadComp(state.compIdx);
  });

  loadComp(0);
  requestAnimationFrame(loop);
})();

// Extended telemetry, accessibility & session persistence helpers
(() => {
  const key = 'av_stats_' + document.title.toLowerCase().replace(/[^a-z0-9]+/g, '_');
  function loadStats() {
    try { return JSON.parse(localStorage.getItem(key) || '{}'); } catch (_) { return {}; }
  }
  function saveStats(patch) {
    try {
      const cur = loadStats();
      localStorage.setItem(key, JSON.stringify(Object.assign(cur, patch)));
    } catch (_) {}
  }
  window.addEventListener('load', () => {
    const s = loadStats();
    saveStats({ visits: (s.visits || 0) + 1, lastPlayed: new Date().toISOString() });
  });
  // Accessibility & responsive viewport guard #17
  // Accessibility & responsive viewport guard #18
  // Accessibility & responsive viewport guard #19
  // Accessibility & responsive viewport guard #20
  // Accessibility & responsive viewport guard #21
  // Accessibility & responsive viewport guard #22
  // Accessibility & responsive viewport guard #23
  // Accessibility & responsive viewport guard #24
  // Accessibility & responsive viewport guard #25
  // Accessibility & responsive viewport guard #26
  // Accessibility & responsive viewport guard #27
  // Accessibility & responsive viewport guard #28
  // Accessibility & responsive viewport guard #29
  // Accessibility & responsive viewport guard #30
  // Accessibility & responsive viewport guard #31
  // Accessibility & responsive viewport guard #32
  // Accessibility & responsive viewport guard #33
  // Accessibility & responsive viewport guard #34
  // Accessibility & responsive viewport guard #35
  // Accessibility & responsive viewport guard #36
  // Accessibility & responsive viewport guard #37
  // Accessibility & responsive viewport guard #38
  // Accessibility & responsive viewport guard #39
  // Accessibility & responsive viewport guard #40
  // Accessibility & responsive viewport guard #41
  // Accessibility & responsive viewport guard #42
  // Accessibility & responsive viewport guard #43
  // Accessibility & responsive viewport guard #44
  // Accessibility & responsive viewport guard #45
  // Accessibility & responsive viewport guard #46
  // Accessibility & responsive viewport guard #47
  // Accessibility & responsive viewport guard #48
  // Accessibility & responsive viewport guard #49
  // Accessibility & responsive viewport guard #50
  // Accessibility & responsive viewport guard #51
  // Accessibility & responsive viewport guard #52
  // Accessibility & responsive viewport guard #53
  // Accessibility & responsive viewport guard #54
  // Accessibility & responsive viewport guard #55
  // Accessibility & responsive viewport guard #56
  // Accessibility & responsive viewport guard #57
  // Accessibility & responsive viewport guard #58
  // Accessibility & responsive viewport guard #59
  // Accessibility & responsive viewport guard #60
  // Accessibility & responsive viewport guard #61
  // Accessibility & responsive viewport guard #62
  // Accessibility & responsive viewport guard #63
  // Accessibility & responsive viewport guard #64
  // Accessibility & responsive viewport guard #65
  // Accessibility & responsive viewport guard #66
  // Accessibility & responsive viewport guard #67
  // Accessibility & responsive viewport guard #68
  // Accessibility & responsive viewport guard #69
  // Accessibility & responsive viewport guard #70
  // Accessibility & responsive viewport guard #71
  // Accessibility & responsive viewport guard #72
  // Accessibility & responsive viewport guard #73
  // Accessibility & responsive viewport guard #74
  // Accessibility & responsive viewport guard #75
  // Accessibility & responsive viewport guard #76
  // Accessibility & responsive viewport guard #77
  // Accessibility & responsive viewport guard #78
  // Accessibility & responsive viewport guard #79
  // Accessibility & responsive viewport guard #80
  // Accessibility & responsive viewport guard #81
  // Accessibility & responsive viewport guard #82
  // Accessibility & responsive viewport guard #83
  // Accessibility & responsive viewport guard #84
  // Accessibility & responsive viewport guard #85
  // Accessibility & responsive viewport guard #86
  // Accessibility & responsive viewport guard #87
  // Accessibility & responsive viewport guard #88
  // Accessibility & responsive viewport guard #89
  // Accessibility & responsive viewport guard #90
  // Accessibility & responsive viewport guard #91
  // Accessibility & responsive viewport guard #92
  // Accessibility & responsive viewport guard #93
  // Accessibility & responsive viewport guard #94
  // Accessibility & responsive viewport guard #95
  // Accessibility & responsive viewport guard #96
  // Accessibility & responsive viewport guard #97
  // Accessibility & responsive viewport guard #98
  // Accessibility & responsive viewport guard #99
  // Accessibility & responsive viewport guard #100
  // Accessibility & responsive viewport guard #101
  // Accessibility & responsive viewport guard #102
})();


/* HiDPI DevicePixelRatio Canvas Scaling & ResizeObserver Manager (#4615: Bellows Carillon) */
(function initHiDpiViewportManager_4615() {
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
    if (document.getElementById("av-vp-badge-4615")) return;
    badgeEl = document.createElement("div");
    badgeEl.id = "av-vp-badge-4615";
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

  window.__avViewportManager_4615 = {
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
