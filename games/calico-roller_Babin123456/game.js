(() => {
  'use strict';

  // ---------------------------------------------------------------------------
  // Pure session core: finite-state machine, simulation clock and versioned save
  // schema. Nothing here touches the DOM, so it can be loaded and tested in Node.
  // ---------------------------------------------------------------------------
  const STATES = Object.freeze({
    START: 'START',
    PLAYING: 'PLAYING',
    PAUSED: 'PAUSED',
    HELP_MODAL: 'HELP_MODAL',
    GAME_OVER: 'GAME_OVER'
  });

  const TRANSITIONS = Object.freeze({
    START: ['PLAYING', 'HELP_MODAL'],
    PLAYING: ['PAUSED', 'HELP_MODAL', 'GAME_OVER'],
    PAUSED: ['PLAYING', 'HELP_MODAL'],
    HELP_MODAL: ['START', 'PLAYING', 'PAUSED', 'GAME_OVER'],
    GAME_OVER: ['PLAYING', 'HELP_MODAL']
  });

  const MAX_DT_MS = 100;
  const BOLTS = 10;

  function createSession(onChange) {
    const session = {
      state: STATES.START,
      returnState: STATES.START,
      clockMs: 0,
      lastTs: null,
      go(next) {
        if (!TRANSITIONS[session.state].includes(next)) return false;
        const prev = session.state;
        session.state = next;
        // Every state change drops the frame reference, so the first PLAYING
        // frame afterwards measures a delta of zero instead of the frozen gap.
        session.lastTs = null;
        if (typeof onChange === 'function') onChange(prev, next);
        return true;
      },
      start() {
        if (session.state !== STATES.START) return false;
        session.clockMs = 0;
        return session.go(STATES.PLAYING);
      },
      pause() { return session.state === STATES.PLAYING && session.go(STATES.PAUSED); },
      resume() { return session.state === STATES.PAUSED && session.go(STATES.PLAYING); },
      openHelp() {
        if (session.state === STATES.HELP_MODAL) return false;
        const from = session.state;
        if (!session.go(STATES.HELP_MODAL)) return false;
        session.returnState = from;
        return true;
      },
      closeHelp() {
        if (session.state !== STATES.HELP_MODAL) return false;
        return session.go(session.returnState);
      },
      finish() { return session.state === STATES.PLAYING && session.go(STATES.GAME_OVER); },
      restart() {
        if (session.state === STATES.HELP_MODAL) return false;
        session.clockMs = 0;
        if (session.state === STATES.PLAYING) { session.lastTs = null; return true; }
        return session.go(STATES.PLAYING);
      },
      tick(ts) {
        if (session.state !== STATES.PLAYING) { session.lastTs = null; return 0; }
        if (session.lastTs === null) { session.lastTs = ts; return 0; }
        const dt = Math.min(MAX_DT_MS, Math.max(0, ts - session.lastTs));
        session.lastTs = ts;
        session.clockMs += dt;
        return dt;
      }
    };
    return session;
  }

  const STATS_VERSION = 1;
  const STATS_KEY = 'av_calico-roller_stats_v1';

  function defaultStats() {
    return { v: STATS_VERSION, bestScore: 0, bestBolts: 0, bestStreak: 0, runs: 0, muted: false, volume: 0.8 };
  }

  function whole(value, max) {
    const n = Number(value);
    return Number.isFinite(n) ? Math.min(max, Math.max(0, Math.floor(n))) : 0;
  }

  function sanitizeStats(raw) {
    const base = defaultStats();
    if (!raw || typeof raw !== 'object' || raw.v !== STATS_VERSION) return base;
    const volume = Number(raw.volume);
    return {
      v: STATS_VERSION,
      bestScore: whole(raw.bestScore, 1000000),
      bestBolts: whole(raw.bestBolts, BOLTS),
      bestStreak: whole(raw.bestStreak, BOLTS),
      runs: whole(raw.runs, 1000000),
      muted: raw.muted === true,
      volume: Number.isFinite(volume) ? Math.min(1, Math.max(0, volume)) : base.volume
    };
  }

  function loadStats(storage) {
    try {
      const text = storage.getItem(STATS_KEY);
      return text ? sanitizeStats(JSON.parse(text)) : defaultStats();
    } catch (_) {
      return defaultStats();
    }
  }

  function saveStats(storage, stats) {
    try {
      storage.setItem(STATS_KEY, JSON.stringify(sanitizeStats(stats)));
      return true;
    } catch (_) {
      return false;
    }
  }

  function safeStorage() {
    try { return window.localStorage; } catch (_) { return null; }
  }

  // Unchanged scoring rule: 130 plus 15 per pixel of registration error under 6.
  function boltScore(err) { return 130 + (6 - err) * 15; }

  function formatClock(ms) {
    const total = Math.floor(ms / 1000);
    return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
  }

  const api = { STATES, TRANSITIONS, MAX_DT_MS, BOLTS, STATS_KEY, STATS_VERSION, createSession, defaultStats, sanitizeStats, loadStats, saveStats, boltScore, formatClock };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof document === 'undefined') return;

  // ---------------------------------------------------------------------------
  // Game
  // ---------------------------------------------------------------------------
  const canvas = document.getElementById('printCanvas');
  const ctx = canvas.getContext('2d');
  const appEl = document.querySelector('.app-shell');
  const el = {
    stage: document.getElementById('stageDisplay'),
    err: document.getElementById('errDisplay'),
    score: document.getElementById('scoreDisplay'),
    time: document.getElementById('timeDisplay'),
    status: document.getElementById('statusBanner'),
    regX: document.getElementById('regXSlider'),
    regY: document.getElementById('regYSlider'),
    regXVal: document.getElementById('regXVal'),
    regYVal: document.getElementById('regYVal'),
    printBtn: document.getElementById('printBtn'),
    resetBtn: document.getElementById('resetBtn'),
    pauseBtn: document.getElementById('pauseBtn'),
    muteBtn: document.getElementById('muteBtn'),
    helpBtn: document.getElementById('helpBtn'),
    closeHelpBtn: document.getElementById('closeHelpBtn'),
    helpModal: document.getElementById('helpModal'),
    sessionModal: document.getElementById('sessionModal'),
    sessionTitle: document.getElementById('sessionTitle'),
    sessionText: document.getElementById('sessionText'),
    sessionStats: document.getElementById('sessionStats'),
    sessionPrimary: document.getElementById('sessionPrimaryBtn'),
    sessionHelp: document.getElementById('sessionHelpBtn'),
    sessionRestart: document.getElementById('sessionRestartBtn')
  };

  const W = canvas.width;
  const H = canvas.height;
  const run = { stage: 1, score: 0, offsetX: 24, offsetY: -18, streak: 0, cleared: 0, failedThisBolt: false, spin: 0 };

  const motionQuery = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  const storage = safeStorage();
  const stats = storage ? loadStats(storage) : defaultStats();
  let sessionToken = null;
  let rafId = 0;
  let torndown = false;
  let restoreFocusEl = null;
  let lastClockText = '';
  const disposers = [];

  function listen(target, type, handler, options) {
    target.addEventListener(type, handler, options);
    disposers.push(() => target.removeEventListener(type, handler, options));
  }

  // ---- Hub bridge -----------------------------------------------------------
  function hubOrigin() {
    const o = window.location && window.location.origin;
    return o && o !== 'null' ? o : '*';
  }

  function toHub(type, extra) {
    if (window.parent === window) return;
    try { window.parent.postMessage(Object.assign({ type, sessionToken }, extra || {}), hubOrigin()); } catch (_) {}
  }

  // ---- Audio ----------------------------------------------------------------
  let audioCtx = null;
  const tones = new Set();

  function audioAllowed() { return !stats.muted && stats.volume > 0; }

  function ensureAudio() {
    if (audioCtx || torndown) return audioCtx;
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    try { audioCtx = new Ctor(); } catch (_) { audioCtx = null; }
    return audioCtx;
  }

  function playTone(freq, seconds) {
    if (!audioAllowed() || session.state !== STATES.PLAYING) return;
    const ac = ensureAudio();
    if (!ac || ac.state === 'closed') return;
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = 'triangle';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.18 * stats.volume, ac.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + seconds);
    osc.connect(gain);
    gain.connect(ac.destination);
    tones.add(osc);
    osc.onended = () => { tones.delete(osc); try { gain.disconnect(); } catch (_) {} };
    osc.start();
    osc.stop(ac.currentTime + seconds);
  }

  function stopTones() {
    tones.forEach((osc) => { try { osc.stop(); } catch (_) {} });
    tones.clear();
  }

  function setAudioRunning(running) {
    if (!audioCtx || audioCtx.state === 'closed') return;
    if (running && audioAllowed()) audioCtx.resume().catch(() => {});
    else if (!running) audioCtx.suspend().catch(() => {});
  }

  function applyAudioPrefs(muted, volume, persist) {
    if (typeof muted === 'boolean') stats.muted = muted;
    if (typeof volume === 'number' && Number.isFinite(volume)) stats.volume = Math.min(1, Math.max(0, volume));
    if (stats.muted) stopTones();
    el.muteBtn.setAttribute('aria-pressed', String(stats.muted));
    el.muteBtn.textContent = stats.muted ? 'Sound: Off' : 'Sound: On';
    if (persist && storage) saveStats(storage, stats);
  }

  // ---- Session --------------------------------------------------------------
  const session = createSession(onStateChange);

  function onStateChange(prev, next) {
    setAudioRunning(next !== STATES.PAUSED && next !== STATES.HELP_MODAL);
    if (prev === STATES.PLAYING && next !== STATES.PLAYING) restoreFocusEl = document.activeElement;
    if (prev === STATES.PLAYING && (next === STATES.PAUSED || next === STATES.HELP_MODAL)) toHub('ARCADEVERSE_GAME_PAUSED');
    if (next === STATES.PLAYING && (prev === STATES.PAUSED || prev === STATES.HELP_MODAL)) toHub('ARCADEVERSE_GAME_RESUMED');
    renderOverlays(prev, next);
  }

  function statRow(label, value) {
    const row = document.createElement('div');
    const dt = document.createElement('dt');
    const dd = document.createElement('dd');
    dt.textContent = label;
    dd.textContent = String(value);
    row.append(dt, dd);
    return row;
  }

  function fillSessionModal(mode) {
    el.sessionStats.replaceChildren();
    if (mode === 'start') {
      el.sessionTitle.textContent = 'Calico Roller';
      el.sessionText.textContent = 'Trim the X and Y shift sliders until the amber intaglio overlay locks onto the cyan base pattern, then pull a print proof. Register ten bolts to finish the run.';
      el.sessionPrimary.textContent = 'Start Run';
      el.sessionRestart.hidden = true;
      el.sessionStats.append(statRow('Best score', stats.bestScore), statRow('Most bolts registered', `${stats.bestBolts} / ${BOLTS}`), statRow('Runs completed', stats.runs));
    } else if (mode === 'pause') {
      el.sessionTitle.textContent = 'Paused';
      el.sessionText.textContent = 'The run clock, roller animation and audio are frozen. Resume continues exactly where you stopped.';
      el.sessionPrimary.textContent = 'Resume';
      el.sessionRestart.hidden = false;
      el.sessionStats.append(statRow('Score', run.score), statRow('Bolt', `${run.stage} / ${BOLTS}`), statRow('Run time', formatClock(session.clockMs)));
    } else {
      el.sessionTitle.textContent = 'Run Complete';
      el.sessionText.textContent = 'All ten textile bolts are registered. Start another run to beat your best.';
      el.sessionPrimary.textContent = 'Play Again';
      el.sessionRestart.hidden = true;
      el.sessionStats.append(statRow('Score', run.score), statRow('Best score', stats.bestScore), statRow('Run time', formatClock(session.clockMs)), statRow('Best first-try streak', stats.bestStreak));
    }
  }

  function renderOverlays(prev, next) {
    const sessionMode = { START: 'start', PAUSED: 'pause', GAME_OVER: 'over' }[next];
    if (sessionMode) fillSessionModal(sessionMode);
    el.sessionModal.classList.toggle('hidden', !sessionMode);
    el.helpModal.classList.toggle('hidden', next !== STATES.HELP_MODAL);
    const blocking = next !== STATES.PLAYING;
    appEl.inert = blocking;
    el.pauseBtn.disabled = blocking;

    let target;
    if (next === STATES.HELP_MODAL) target = el.closeHelpBtn;
    else if (sessionMode) target = prev === STATES.HELP_MODAL ? el.sessionHelp : el.sessionPrimary;
    else if (prev === STATES.START) target = el.regX;
    else target = restoreFocusEl && document.contains(restoreFocusEl) && !restoreFocusEl.disabled && restoreFocusEl !== document.body ? restoreFocusEl : el.regX;
    if (target && typeof target.focus === 'function') target.focus();
    updateHud();
  }

  function trapFocus(e) {
    const modal = !el.helpModal.classList.contains('hidden') ? el.helpModal : (!el.sessionModal.classList.contains('hidden') ? el.sessionModal : null);
    if (!modal) return false;
    const items = Array.from(modal.querySelectorAll('button')).filter((b) => !b.disabled && !b.hidden);
    if (!items.length) return false;
    const first = items[0];
    const last = items[items.length - 1];
    if (!modal.contains(document.activeElement)) { first.focus(); return true; }
    if (e.shiftKey && document.activeElement === first) { last.focus(); return true; }
    if (!e.shiftKey && document.activeElement === last) { first.focus(); return true; }
    return false;
  }

  // ---- Game rules (unchanged from the original game) ------------------------
  function sliderX() { return parseInt(el.regX.value, 10); }
  function sliderY() { return parseInt(el.regY.value, 10); }

  function getErr() {
    return Math.round(Math.hypot(sliderX() + run.offsetX, sliderY() + run.offsetY));
  }

  function setupStage(lvl) {
    run.stage = lvl;
    run.offsetX = ((lvl * 19) % 44) - 22;
    run.offsetY = ((lvl * 23) % 44) - 22;
    if (run.offsetX === 0 && run.offsetY === 0) run.offsetX = 18;
    run.failedThisBolt = false;
    el.status.textContent = `Bolt ${run.stage}: Align the intaglio roller overlay within 6 px error.`;
    updateHud();
    render();
  }

  function updateHud() {
    const err = getErr();
    el.stage.textContent = `${run.stage} / ${BOLTS}`;
    el.err.textContent = `${err} px`;
    el.err.style.color = err <= 6 ? '#4ade80' : '#f87171';
    el.score.textContent = String(run.score);
    const clock = formatClock(session.clockMs);
    if (clock !== lastClockText) { lastClockText = clock; el.time.textContent = clock; }
  }

  function drawMotif(ox, oy, color) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 4; c++) {
        const cx = 210 + c * 160 + ox;
        const cy = 110 + r * 120 + oy;
        ctx.beginPath();
        ctx.moveTo(cx, cy - 28);
        ctx.lineTo(cx + 28, cy);
        ctx.lineTo(cx, cy + 28);
        ctx.lineTo(cx - 28, cy);
        ctx.closePath();
        ctx.stroke();
      }
    }
  }

  // The copper cylinders in the side margins turn with the simulation clock,
  // so they stop while the session is paused.
  function drawCylinder(cx, dir) {
    ctx.fillStyle = '#7c4a1d';
    ctx.beginPath(); ctx.arc(cx, H / 2, 32, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 3;
    const a = run.spin * dir;
    ctx.beginPath();
    ctx.moveTo(cx, H / 2);
    ctx.lineTo(cx + Math.cos(a) * 28, H / 2 + Math.sin(a) * 28);
    ctx.stroke();
  }

  function render() {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#1e1b24';
    ctx.fillRect(100, 40, W - 200, H - 80);
    drawCylinder(50, 1);
    drawCylinder(W - 50, -1);

    const err = getErr();
    drawMotif(0, 0, 'rgba(56, 189, 248, 0.75)');
    drawMotif(sliderX() + run.offsetX, sliderY() + run.offsetY, err <= 6 ? '#4ade80' : 'rgba(245, 158, 11, 0.85)');
  }

  function loop(ts) {
    if (torndown) return;
    const dt = session.tick(ts);
    if (dt) {
      run.spin = (run.spin + (dt / 1000) * (motionQuery && motionQuery.matches ? 0 : 1.8)) % (Math.PI * 2);
      updateHud();
      render();
    }
    rafId = requestAnimationFrame(loop);
  }

  function recordRunEnd() {
    const isHighScore = run.score > stats.bestScore;
    stats.runs += 1;
    stats.bestScore = Math.max(stats.bestScore, run.score);
    stats.bestBolts = Math.max(stats.bestBolts, run.cleared);
    if (storage) saveStats(storage, stats);
    toHub('ARCADEVERSE_GAME_SCORE', { score: run.score });
    toHub('ARCADEVERSE_GAME_OVER', { details: { score: run.score, isHighScore } });
  }

  function pullPrint() {
    if (session.state !== STATES.PLAYING) return;
    const err = getErr();
    if (err <= 6) {
      run.score += boltScore(err);
      run.cleared = Math.max(run.cleared, run.stage);
      run.streak = run.failedThisBolt ? 0 : run.streak + 1;
      stats.bestStreak = Math.max(stats.bestStreak, run.streak);
      stats.bestBolts = Math.max(stats.bestBolts, run.cleared);
      playTone(660, 0.18);
      toHub('ARCADEVERSE_GAME_SCORE', { score: run.score });
      if (run.stage >= BOLTS) {
        recordRunEnd();
        updateHud();
        session.finish();
      } else {
        setupStage(run.stage + 1);
      }
    } else {
      run.failedThisBolt = true;
      run.score = Math.max(0, run.score - 25);
      el.status.textContent = `Misregistration ${err} px — adjust X/Y shifts closer to 0.`;
      playTone(200, 0.22);
      updateHud();
    }
  }

  // One-click restart: purge transient state, sliders, tones and the clock.
  function restartRun() {
    if (session.state === STATES.HELP_MODAL || torndown) return;
    stopTones();
    Object.assign(run, { score: 0, streak: 0, cleared: 0, spin: 0 });
    el.regX.value = '0';
    el.regY.value = '0';
    el.regXVal.textContent = '0';
    el.regYVal.textContent = '0';
    if (session.state === STATES.START) session.start();
    else if (!session.restart()) return;
    setupStage(1);
  }

  // ---- Input ----------------------------------------------------------------
  function togglePause() {
    if (session.state === STATES.PLAYING) session.pause();
    else if (session.state === STATES.PAUSED) session.resume();
  }

  function onKeyDown(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Tab') { if (trapFocus(e)) e.preventDefault(); return; }
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (e.code === 'Space') {
      if (session.state === STATES.PLAYING && !(e.target && e.target.tagName === 'BUTTON')) { e.preventDefault(); pullPrint(); }
    } else if (key === 'Escape') {
      if (session.state === STATES.HELP_MODAL) session.closeHelp();
      else togglePause();
      e.preventDefault();
    } else if (key === 'p') {
      togglePause();
    } else if (key === 'r') {
      restartRun();
    } else if (key === 'm') {
      applyAudioPrefs(!stats.muted, undefined, true);
    } else if (key === 'h' || key === '?') {
      if (session.state === STATES.HELP_MODAL) session.closeHelp(); else session.openHelp();
    }
  }

  function onAutoPause() {
    if (session.state === STATES.PLAYING) session.pause();
  }

  function onHubMessage(e) {
    if (e.source !== window.parent || !e.data || typeof e.data !== 'object') return;
    const msg = e.data;
    if (sessionToken && msg.sessionToken && msg.sessionToken !== sessionToken) return;
    switch (msg.type) {
      case 'AV_INIT_SESSION':
        sessionToken = typeof msg.sessionToken === 'string' ? msg.sessionToken : null;
        toHub('AV_SESSION_ACK');
        toHub('ARCADEVERSE_REQUEST_AUDIO_CONFIG');
        break;
      case 'ARCADEVERSE_PAUSE':
      case 'ARCADEVERSE_ESC_PAUSE':
        onAutoPause();
        break;
      case 'ARCADEVERSE_RESUME':
        session.resume();
        break;
      case 'ARCADEVERSE_AUDIO_CONFIG':
      case 'ARCADEVERSE_VOLUME_SYNC':
        applyAudioPrefs(typeof msg.muted === 'boolean' ? msg.muted : undefined, typeof msg.volume === 'number' ? msg.volume : undefined, false);
        break;
      case 'ARCADEVERSE_TEARDOWN':
        teardown();
        break;
      default:
    }
  }

  function teardown() {
    if (torndown) return;
    torndown = true;
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
    stopTones();
    if (storage) saveStats(storage, stats);
    if (audioCtx && audioCtx.state !== 'closed') audioCtx.close().catch(() => {});
    audioCtx = null;
    disposers.splice(0).forEach((fn) => fn());
  }

  // ---- Wiring ---------------------------------------------------------------
  listen(el.regX, 'input', () => { el.regXVal.textContent = el.regX.value; updateHud(); render(); });
  listen(el.regY, 'input', () => { el.regYVal.textContent = el.regY.value; updateHud(); render(); });
  listen(el.printBtn, 'click', pullPrint);
  listen(el.resetBtn, 'click', restartRun);
  listen(el.pauseBtn, 'click', togglePause);
  listen(el.muteBtn, 'click', () => applyAudioPrefs(!stats.muted, undefined, true));
  listen(el.helpBtn, 'click', () => session.openHelp());
  listen(el.closeHelpBtn, 'click', () => session.closeHelp());
  listen(el.sessionHelp, 'click', () => session.openHelp());
  listen(el.sessionRestart, 'click', restartRun);
  listen(el.sessionPrimary, 'click', () => {
    ensureAudio();
    if (session.state === STATES.PAUSED) session.resume();
    else restartRun();
  });
  listen(document, 'keydown', onKeyDown);
  listen(document, 'visibilitychange', () => { if (document.hidden) onAutoPause(); });
  listen(window, 'blur', onAutoPause);
  listen(window, 'message', onHubMessage);
  listen(window, 'pagehide', teardown);

  applyAudioPrefs(undefined, undefined, false);
  setupStage(1);
  renderOverlays(null, STATES.START);
  rafId = requestAnimationFrame(loop);
  toHub('ARCADEVERSE_REQUEST_AUDIO_CONFIG');
})();
