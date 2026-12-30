(() => {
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
        // Any change of state drops the frame reference so the next PLAYING
        // frame measures a delta of zero instead of the time spent frozen.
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
  const STATS_KEY = 'av_calender-roll_stats_v1';

  function defaultStats() {
    return { v: STATS_VERSION, bestScore: 0, bestGrade: 0, bestStreak: 0, runs: 0, muted: false, volume: 0.8 };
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
      bestGrade: whole(raw.bestGrade, 10),
      bestStreak: whole(raw.bestStreak, 10),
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

  // 100 points per grade plus 5 per second left under a 30 second grade budget.
  function gradeScore(gradeMs) {
    return 100 + Math.max(0, 30 - Math.floor(gradeMs / 1000)) * 5;
  }

  function formatClock(ms) {
    const total = Math.floor(ms / 1000);
    return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
  }

  const api = { STATES, TRANSITIONS, MAX_DT_MS, STATS_KEY, STATS_VERSION, createSession, defaultStats, sanitizeStats, loadStats, saveStats, gradeScore, formatClock };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof document === 'undefined') return;

  // ---------------------------------------------------------------------------
  // Game
  // ---------------------------------------------------------------------------
  const canvas = document.getElementById('roll-canvas');
  const ctx = canvas.getContext('2d');
  const appEl = document.querySelector('.app');

  const GRADES = Array.from({ length: 10 }, (_, i) => ({
    targetGloss: 65 + i * 3,
    idealCrown: 40 + (i % 5) * 10
  }));

  const DEFAULTS = { nip: 120, crown: 50, tension: 60 };
  const state = { gradeIdx: 0, nip: DEFAULTS.nip, crown: DEFAULTS.crown, tension: DEFAULTS.tension, roll: 0 };
  const run = { score: 0, streak: 0, gradeStartMs: 0, failedThisGrade: false, cleared: 0 };

  const el = {
    gradeLabel: document.getElementById('grade-label'),
    glossVal: document.getElementById('gloss-val'),
    tensVal: document.getElementById('tens-val'),
    scoreVal: document.getElementById('score-val'),
    timeVal: document.getElementById('time-val'),
    nipSlider: document.getElementById('nip-slider'),
    crownSlider: document.getElementById('crown-slider'),
    tensSlider: document.getElementById('tens-slider'),
    nipReadout: document.getElementById('nip-readout'),
    crownReadout: document.getElementById('crown-readout'),
    tensReadout: document.getElementById('tens-readout'),
    btnRun: document.getElementById('btn-run'),
    btnReset: document.getElementById('btn-reset'),
    btnNext: document.getElementById('btn-next'),
    btnPause: document.getElementById('btn-pause'),
    btnMute: document.getElementById('btn-mute'),
    statusBanner: document.getElementById('status-banner'),
    helpModal: document.getElementById('help-modal'),
    btnHelp: document.getElementById('btn-help'),
    btnCloseHelp: document.getElementById('btn-close-help'),
    sessionModal: document.getElementById('session-modal'),
    sessionTitle: document.getElementById('session-title'),
    sessionText: document.getElementById('session-text'),
    sessionStats: document.getElementById('session-stats'),
    btnPrimary: document.getElementById('btn-session-primary'),
    btnSessionHelp: document.getElementById('btn-session-help'),
    btnSessionRestart: document.getElementById('btn-session-restart')
  };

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
    osc.type = 'sine';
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
    el.btnMute.setAttribute('aria-pressed', String(stats.muted));
    el.btnMute.textContent = stats.muted ? 'Sound: Off' : 'Sound: On';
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

  function firstFocusable(root) {
    return root.querySelector('button:not(:disabled)');
  }

  function setOverlayOpen(modal, open) {
    modal.classList.toggle('hidden', !open);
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
      el.sessionTitle.textContent = 'Calender Roll';
      el.sessionText.textContent = 'Tune nip pressure, crown camber and web tension to hit each paper grade target gloss without snapping the sheet.';
      el.btnPrimary.textContent = 'Start Run';
      el.btnSessionRestart.hidden = true;
      el.sessionStats.append(statRow('Best score', stats.bestScore), statRow('Best grade cleared', `${stats.bestGrade} / ${GRADES.length}`), statRow('Runs completed', stats.runs));
    } else if (mode === 'pause') {
      el.sessionTitle.textContent = 'Paused';
      el.sessionText.textContent = 'The roll clock and audio are frozen. Resume continues exactly where you stopped.';
      el.btnPrimary.textContent = 'Resume';
      el.btnSessionRestart.hidden = false;
      el.sessionStats.append(statRow('Score', run.score), statRow('Grade', `${state.gradeIdx + 1} / ${GRADES.length}`), statRow('Run time', formatClock(session.clockMs)));
    } else {
      el.sessionTitle.textContent = 'Run Complete';
      el.sessionText.textContent = 'All ten paper grades are calendered. Start another run to beat your best.';
      el.btnPrimary.textContent = 'Play Again';
      el.btnSessionRestart.hidden = true;
      el.sessionStats.append(statRow('Score', run.score), statRow('Best score', stats.bestScore), statRow('Run time', formatClock(session.clockMs)), statRow('Best first-try streak', stats.bestStreak));
    }
  }

  function renderOverlays(prev, next) {
    const sessionMode = { START: 'start', PAUSED: 'pause', GAME_OVER: 'over' }[next];
    if (sessionMode) fillSessionModal(sessionMode);
    setOverlayOpen(el.sessionModal, Boolean(sessionMode));
    setOverlayOpen(el.helpModal, next === STATES.HELP_MODAL);
    const blocking = next !== STATES.PLAYING;
    appEl.inert = blocking;
    el.btnPause.disabled = blocking;

    let target = null;
    if (next === STATES.HELP_MODAL) target = el.btnCloseHelp;
    else if (sessionMode) target = prev === STATES.HELP_MODAL ? el.btnSessionHelp : el.btnPrimary;
    else target = restoreFocusEl && document.contains(restoreFocusEl) && !restoreFocusEl.disabled && restoreFocusEl !== document.body ? restoreFocusEl : el.nipSlider;
    if (next === STATES.PLAYING && prev === STATES.START) target = el.nipSlider;
    if (target && typeof target.focus === 'function') target.focus();
    updateHUD();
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

  // ---- Simulation -----------------------------------------------------------
  function calcGloss() {
    return Math.round(35 + state.nip * 0.35 - Math.abs(state.crown - GRADES[state.gradeIdx].idealCrown) * 0.2);
  }

  function setBanner(kind, text) {
    el.statusBanner.className = kind ? `status-banner ${kind}` : 'status-banner';
    el.statusBanner.textContent = text;
  }

  function loadGrade(idx) {
    state.gradeIdx = idx;
    run.gradeStartMs = session.clockMs;
    run.failedThisGrade = false;
    el.btnNext.disabled = true;
    setBanner('', `Target Gloss: ${GRADES[idx].targetGloss} GU (tolerance +/- 4 GU).`);
    updateHUD();
  }

  function updateHUD() {
    el.gradeLabel.textContent = `${state.gradeIdx + 1} / ${GRADES.length}`;
    el.glossVal.textContent = `${calcGloss()} GU`;
    el.tensVal.textContent = state.tension > 88 ? 'WEB BREAK RISK' : 'SAFE';
    el.nipReadout.textContent = `${state.nip}`;
    el.crownReadout.textContent = `${state.crown}`;
    el.tensReadout.textContent = `${state.tension}`;
    el.scoreVal.textContent = `${run.score}`;
    const clock = formatClock(session.clockMs);
    if (clock !== lastClockText) { lastClockText = clock; el.timeVal.textContent = clock; }
  }

  function syncSliders() {
    el.nipSlider.value = String(state.nip);
    el.crownSlider.value = String(state.crown);
    el.tensSlider.value = String(state.tension);
  }

  // One-click restart: purge transient state, sliders, tones and timers.
  function restartRun() {
    if (session.state === STATES.HELP_MODAL || torndown) return;
    stopTones();
    Object.assign(state, DEFAULTS, { roll: 0 });
    Object.assign(run, { score: 0, streak: 0, gradeStartMs: 0, failedThisGrade: false, cleared: 0 });
    syncSliders();
    if (session.state === STATES.START) {
      session.start();
    } else if (!session.restart()) {
      return;
    }
    loadGrade(0);
  }

  function recordRunEnd() {
    const isHighScore = run.score > stats.bestScore;
    stats.runs += 1;
    stats.bestScore = Math.max(stats.bestScore, run.score);
    stats.bestGrade = Math.max(stats.bestGrade, run.cleared);
    if (storage) saveStats(storage, stats);
    toHub('ARCADEVERSE_GAME_SCORE', { score: run.score });
    toHub('ARCADEVERSE_GAME_OVER', { details: { score: run.score, isHighScore } });
  }

  function verifySheet() {
    if (session.state !== STATES.PLAYING) return;
    const g = GRADES[state.gradeIdx];
    const gloss = calcGloss();
    if (state.tension > 88) {
      run.failedThisGrade = true;
      setBanner('bad', 'Web snapped! Lower dancer tension below 88%.');
      playTone(150, 0.25);
    } else if (Math.abs(gloss - g.targetGloss) <= 4) {
      run.cleared = Math.max(run.cleared, state.gradeIdx + 1);
      run.score += gradeScore(session.clockMs - run.gradeStartMs);
      run.streak = run.failedThisGrade ? 0 : run.streak + 1;
      stats.bestStreak = Math.max(stats.bestStreak, run.streak);
      stats.bestGrade = Math.max(stats.bestGrade, run.cleared);
      setBanner('ok', `Grade passed! Gloss ${gloss} GU.`);
      el.btnNext.disabled = state.gradeIdx >= GRADES.length - 1;
      playTone(660, 0.18);
      toHub('ARCADEVERSE_GAME_SCORE', { score: run.score });
      if (state.gradeIdx >= GRADES.length - 1) {
        recordRunEnd();
        session.finish();
      }
    } else {
      run.failedThisGrade = true;
      setBanner('bad', `Gloss ${gloss} GU vs target ${g.targetGloss} GU. Adjust nip/crown.`);
      playTone(220, 0.2);
    }
    updateHUD();
  }

  function rollSpeed() {
    return motionQuery && motionQuery.matches ? 0 : 1.6;
  }

  function draw(ts) {
    if (torndown) return;
    const dt = session.tick(ts);
    state.roll = (state.roll + (dt / 1000) * rollSpeed()) % (Math.PI * 2);
    if (dt) updateHUD();

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Top & bottom calender rolls
    ctx.fillStyle = '#64748b';
    ctx.beginPath(); ctx.arc(380, 145, 65, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(380, 295, 65, 0, Math.PI * 2); ctx.fill();

    // Roll markers: rotate with the simulation clock, so they freeze on pause
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 3;
    [[145, 1], [295, -1]].forEach(([cy, dir]) => {
      const a = state.roll * dir;
      ctx.beginPath();
      ctx.moveTo(380, cy);
      ctx.lineTo(380 + Math.cos(a) * 58, cy + Math.sin(a) * 58);
      ctx.stroke();
    });

    // Paper web
    ctx.strokeStyle = state.tension > 88 ? '#ef4444' : '#f8fafc';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(40, 220);
    ctx.lineTo(720, 220);
    ctx.stroke();

    rafId = requestAnimationFrame(draw);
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
    if (key === 'Escape') {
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
  listen(el.nipSlider, 'input', (e) => { state.nip = Number(e.target.value); updateHUD(); });
  listen(el.crownSlider, 'input', (e) => { state.crown = Number(e.target.value); updateHUD(); });
  listen(el.tensSlider, 'input', (e) => { state.tension = Number(e.target.value); updateHUD(); });
  listen(el.btnRun, 'click', verifySheet);
  listen(el.btnReset, 'click', restartRun);
  listen(el.btnNext, 'click', () => {
    if (session.state === STATES.PLAYING && state.gradeIdx < GRADES.length - 1) loadGrade(state.gradeIdx + 1);
  });
  listen(el.btnPause, 'click', togglePause);
  listen(el.btnMute, 'click', () => applyAudioPrefs(!stats.muted, undefined, true));
  listen(el.btnHelp, 'click', () => session.openHelp());
  listen(el.btnCloseHelp, 'click', () => session.closeHelp());
  listen(el.btnSessionHelp, 'click', () => session.openHelp());
  listen(el.btnSessionRestart, 'click', restartRun);
  listen(el.btnPrimary, 'click', () => {
    ensureAudio();
    if (session.state === STATES.START) { restartRun(); }
    else if (session.state === STATES.PAUSED) session.resume();
    else if (session.state === STATES.GAME_OVER) restartRun();
  });
  listen(document, 'keydown', onKeyDown);
  listen(document, 'visibilitychange', () => { if (document.hidden) onAutoPause(); });
  listen(window, 'blur', onAutoPause);
  listen(window, 'message', onHubMessage);
  listen(window, 'pagehide', teardown);

  applyAudioPrefs(undefined, undefined, false);
  syncSliders();
  loadGrade(0);
  renderOverlays(null, STATES.START);
  rafId = requestAnimationFrame(draw);
  toHub('ARCADEVERSE_REQUEST_AUDIO_CONFIG');
})();
