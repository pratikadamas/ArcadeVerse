(function (root) {
  'use strict';

  /* ------------------------------------------------------------------
   * Session core (DOM free, unit tested by scripts/tests)
   * ---------------------------------------------------------------- */

  const STATES = Object.freeze({
    START: 'START',
    PLAYING: 'PLAYING',
    PAUSED: 'PAUSED',
    HELP_MODAL: 'HELP_MODAL',
    GAME_OVER: 'GAME_OVER',
  });

  // Legal moves of the session finite-state machine.
  const TRANSITIONS = Object.freeze({
    START: ['PLAYING', 'HELP_MODAL'],
    PLAYING: ['PAUSED', 'HELP_MODAL', 'GAME_OVER'],
    PAUSED: ['PLAYING', 'HELP_MODAL'],
    HELP_MODAL: ['START', 'PLAYING', 'PAUSED'],
    GAME_OVER: ['PLAYING', 'HELP_MODAL'],
  });

  const MAX_FRAME_MS = 250; // a stalled tab can never add more than this per tick

  function createClock() {
    const clock = { elapsedMs: 0, running: false, lastTs: 0 };
    clock.start = (now) => {
      clock.running = true;
      clock.lastTs = now; // reset on resume: no jump spike
    };
    clock.tick = (now) => {
      if (!clock.running) return clock.elapsedMs;
      const delta = Math.min(Math.max(now - clock.lastTs, 0), MAX_FRAME_MS);
      clock.elapsedMs += delta;
      clock.lastTs = now;
      return clock.elapsedMs;
    };
    clock.stop = (now) => {
      clock.tick(now);
      clock.running = false;
    };
    clock.reset = () => {
      clock.elapsedMs = 0;
      clock.running = false;
      clock.lastTs = 0;
    };
    return clock;
  }

  function createSession(opts) {
    const options = opts || {};
    const now = options.now || (() => Date.now());
    const onChange = options.onChange || (() => {});
    const clock = createClock();
    const session = { state: STATES.START, helpFrom: null, clock };

    function move(to) {
      const from = session.state;
      if (!TRANSITIONS[from] || TRANSITIONS[from].indexOf(to) === -1) return false;
      if (from === STATES.HELP_MODAL && to !== session.helpFrom) return false;
      if (to === STATES.HELP_MODAL) session.helpFrom = from;
      if (from === STATES.PLAYING) clock.stop(now());
      session.state = to;
      if (from === STATES.HELP_MODAL) session.helpFrom = null;
      if (to === STATES.PLAYING) clock.start(now());
      onChange(from, to);
      return true;
    }

    session.begin = () => {
      if (session.state !== STATES.START) return false;
      clock.reset();
      return move(STATES.PLAYING);
    };
    session.pause = () => (session.state === STATES.PLAYING ? move(STATES.PAUSED) : false);
    session.resume = () => (session.state === STATES.PAUSED ? move(STATES.PLAYING) : false);
    session.togglePause = () => {
      if (session.state === STATES.PLAYING) return move(STATES.PAUSED);
      if (session.state === STATES.PAUSED) return move(STATES.PLAYING);
      return false;
    };
    session.openHelp = () => move(STATES.HELP_MODAL);
    session.closeHelp = () => (session.state === STATES.HELP_MODAL ? move(session.helpFrom) : false);
    session.finish = () => move(STATES.GAME_OVER);
    // Blur / hidden tab: freeze a live game, and make a help dialog opened
    // over a live game return to the pause screen instead of the running game.
    session.autoPause = () => {
      if (session.state === STATES.PLAYING) return move(STATES.PAUSED);
      if (session.state === STATES.HELP_MODAL && session.helpFrom === STATES.PLAYING) {
        session.helpFrom = STATES.PAUSED;
        onChange(STATES.HELP_MODAL, STATES.HELP_MODAL);
        return true;
      }
      return false;
    };
    // Instant restart from START, PLAYING, PAUSED or GAME_OVER.
    session.restart = () => {
      if (session.state === STATES.HELP_MODAL) return false;
      const from = session.state;
      if (from === STATES.PLAYING) clock.stop(now());
      clock.reset();
      session.state = STATES.PLAYING;
      clock.start(now());
      onChange(from, STATES.PLAYING);
      return true;
    };
    session.tick = () => clock.tick(now());
    return session;
  }

  /* ---------------- Versioned personal stats ---------------- */

  const STORE_VERSION = 1;
  const STORE_KEY = 'av_cartographer-contour_babin123456_stats';

  function defaultStats() {
    return {
      v: STORE_VERSION,
      bestScore: 0,
      bestStage: 0,
      bestAccuracy: 0,
      bestTimeMs: 0,
      runsCompleted: 0,
      muted: false,
      volume: 0.7,
    };
  }

  function cleanNumber(value, min, max, fallback) {
    if (typeof value !== 'number' || !isFinite(value)) return fallback;
    return Math.min(max, Math.max(min, value));
  }

  // Accepts anything (parsed JSON, null, strings...) and returns a valid record.
  function sanitizeStats(raw) {
    const base = defaultStats();
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base;
    if (raw.v !== STORE_VERSION) return base;
    return {
      v: STORE_VERSION,
      bestScore: Math.round(cleanNumber(raw.bestScore, 0, 100000, 0)),
      bestStage: Math.round(cleanNumber(raw.bestStage, 0, 12, 0)),
      bestAccuracy: Math.round(cleanNumber(raw.bestAccuracy, 0, 100, 0)),
      bestTimeMs: Math.round(cleanNumber(raw.bestTimeMs, 0, 86400000, 0)),
      runsCompleted: Math.round(cleanNumber(raw.runsCompleted, 0, 1000000, 0)),
      muted: raw.muted === true,
      volume: cleanNumber(raw.volume, 0, 1, base.volume),
    };
  }

  function loadStats(storage) {
    try {
      if (!storage) return defaultStats();
      const text = storage.getItem(STORE_KEY);
      if (text === null || text === undefined) return defaultStats();
      return sanitizeStats(JSON.parse(text));
    } catch (_) {
      return defaultStats();
    }
  }

  function saveStats(storage, stats) {
    try {
      if (!storage) return false;
      storage.setItem(STORE_KEY, JSON.stringify(sanitizeStats(stats)));
      return true;
    } catch (_) {
      return false;
    }
  }

  // run: { score, stage, accuracy, timeMs, completed }
  function applyRun(stats, run) {
    const next = sanitizeStats(stats);
    next.bestScore = Math.max(next.bestScore, run.score || 0);
    next.bestStage = Math.max(next.bestStage, run.stage || 0);
    next.bestAccuracy = Math.max(next.bestAccuracy, run.accuracy || 0);
    if (run.completed) {
      next.runsCompleted += 1;
      if (run.timeMs > 0 && (next.bestTimeMs === 0 || run.timeMs < next.bestTimeMs)) {
        next.bestTimeMs = Math.round(run.timeMs);
      }
    }
    return sanitizeStats(next);
  }

  /* ---------------- Hub audio bridge ---------------- */

  // Reads the hub's audio messages; returns { muted?, volume? } or null.
  function parseHubAudio(data) {
    if (!data || typeof data !== 'object') return null;
    const out = {};
    const src = data.type === 'AV_MUTE_CHANGE' ? data.payload : data;
    if (!src || typeof src !== 'object') return null;
    if (data.type !== 'ARCADEVERSE_AUDIO_CONFIG' && data.type !== 'ARCADEVERSE_VOLUME_SYNC' && data.type !== 'AV_MUTE_CHANGE') {
      return null;
    }
    if (typeof src.muted === 'boolean') out.muted = src.muted;
    if (typeof src.volume === 'number' && isFinite(src.volume)) out.volume = Math.min(1, Math.max(0, src.volume));
    return Object.keys(out).length ? out : null;
  }

  function formatTime(ms) {
    const total = Math.floor(Math.max(0, ms) / 1000);
    const m = Math.floor(total / 60);
    const s = total % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  }

  const api = {
    STATES, TRANSITIONS, MAX_FRAME_MS, STORE_KEY, STORE_VERSION,
    createClock, createSession, defaultStats, sanitizeStats, loadStats, saveStats,
    applyRun, parseHubAudio, formatTime,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof document === 'undefined') return;

  /* ------------------------------------------------------------------
   * Game (browser only)
   * ---------------------------------------------------------------- */

  const canvas = document.getElementById('map-canvas');
  const ctx = canvas.getContext('2d');
  const pCanvas = document.getElementById('profile-canvas');
  const pCtx = pCanvas.getContext('2d');
  const lifetime = new AbortController();
  const listen = (target, type, fn, opts) => {
    target.addEventListener(type, fn, Object.assign({ signal: lifetime.signal }, opts || {}));
  };

  const LEVELS = Array.from({ length: 12 }, (_, i) => ({
    id: i + 1,
    peakX: 280 + (i % 4) * 70,
    peakY: 220 + (i % 3) * 40,
    spread: 110 + (i % 3) * 20,
  }));

  const state = {
    levelIdx: 0,
    strokes: [],
    drawing: false,
    won: false,
    stageScores: [],
  };

  const els = {
    app: document.querySelector('.app'),
    level: document.getElementById('hud-level'),
    acc: document.getElementById('hud-acc'),
    time: document.getElementById('hud-time'),
    ctrlElev: document.getElementById('ctrl-elev'),
    btnCheck: document.getElementById('btn-check'),
    btnClear: document.getElementById('btn-clear'),
    btnNext: document.getElementById('btn-next'),
    btnHelp: document.getElementById('btn-help'),
    btnPause: document.getElementById('btn-pause'),
    btnSound: document.getElementById('btn-sound'),
    btnRestart: document.getElementById('btn-restart'),
    status: document.getElementById('status-banner'),
    legendKeys: document.getElementById('legend-keys'),
    startBest: document.getElementById('start-best'),
    overSummary: document.getElementById('over-summary'),
    overlays: {
      START: document.getElementById('overlay-start'),
      PAUSED: document.getElementById('overlay-pause'),
      HELP_MODAL: document.getElementById('help-modal'),
      GAME_OVER: document.getElementById('overlay-over'),
    },
  };

  /* ---- storage (blocked or corrupted storage never throws) ---- */
  function getStorage() {
    try { return root.localStorage || null; } catch (_) { return null; }
  }
  let stats = loadStats(getStorage());
  const persist = () => saveStats(getStorage(), stats);

  /* ---- audio ---- */
  const audio = (() => {
    let ac = null;
    let master = null;
    let muted = stats.muted;
    let volume = stats.volume;
    let closed = false;
    const level = () => (muted ? 0 : volume);
    function ensure() {
      if (ac || closed) return ac;
      const Ctor = root.AudioContext || root.webkitAudioContext;
      if (!Ctor) return null;
      try {
        ac = new Ctor();
        master = ac.createGain();
        master.gain.value = level();
        master.connect(ac.destination);
      } catch (_) {
        ac = null;
      }
      return ac;
    }
    function applyGain() {
      if (master) master.gain.value = level();
    }
    function tone(freq, start, dur, type, peak) {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = type || 'sine';
      osc.frequency.value = freq;
      const t0 = ac.currentTime + start;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(peak || 0.2, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g);
      g.connect(master);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    }
    const CUES = {
      stroke100: () => tone(220, 0, 0.08, 'triangle', 0.15),
      stroke200: () => tone(330, 0, 0.08, 'triangle', 0.15),
      stroke300: () => tone(440, 0, 0.08, 'triangle', 0.15),
      ok: () => { tone(392, 0, 0.14, 'sine'); tone(523, 0.12, 0.2, 'sine'); },
      fail: () => tone(150, 0, 0.25, 'sawtooth', 0.12),
      clear: () => tone(260, 0, 0.1, 'square', 0.08),
      finish: () => { [392, 494, 587, 784].forEach((f, i) => tone(f, i * 0.12, 0.3, 'sine')); },
    };
    return {
      cue(name) {
        if (!ensure() || !CUES[name]) return;
        if (ac.state === 'suspended' && session.state === STATES.PLAYING) ac.resume().catch(() => {});
        CUES[name]();
      },
      suspend() { if (ac && ac.state === 'running') ac.suspend().catch(() => {}); },
      resume() { if (ac && ac.state === 'suspended') ac.resume().catch(() => {}); },
      setMuted(v) { muted = !!v; applyGain(); },
      setVolume(v) { volume = Math.min(1, Math.max(0, v)); applyGain(); },
      isMuted: () => muted,
      getVolume: () => volume,
      close() {
        closed = true;
        if (ac) { ac.close().catch(() => {}); ac = null; master = null; }
      },
    };
  })();

  function renderSound() {
    const muted = audio.isMuted();
    els.btnSound.setAttribute('aria-pressed', muted ? 'true' : 'false');
    els.btnSound.textContent = muted ? 'Sound Off' : 'Sound On';
  }
  function setMuted(v) {
    audio.setMuted(v);
    stats.muted = audio.isMuted();
    persist();
    renderSound();
  }

  /* ---- hub messaging ---- */
  function postHub(msg) {
    try {
      if (root.parent && root.parent !== root) root.parent.postMessage(msg, '*');
    } catch (_) { /* sandboxed parent */ }
  }

  /* ---- session wiring ---- */
  let rafId = 0;
  let pauseReason = null; // 'user' | 'auto' | 'hub'
  let nextPauseReason = 'user';
  const focusMemo = { beforeOverlay: null, helpOpener: null };

  const session = createSession({
    now: () => (root.performance ? root.performance.now() : Date.now()),
    onChange: onSessionChange,
  });

  function frame() {
    rafId = 0;
    if (session.state !== STATES.PLAYING) return;
    els.time.textContent = formatTime(session.tick());
    rafId = root.requestAnimationFrame(frame);
  }
  function startLoop() { if (!rafId) rafId = root.requestAnimationFrame(frame); }
  function stopLoop() {
    if (rafId) root.cancelAnimationFrame(rafId);
    rafId = 0;
  }

  function isVisible(el) {
    return !!el && el.isConnected && !el.closest('[inert]') && !el.closest('.hidden');
  }

  function focusables(container) {
    return Array.from(container.querySelectorAll('button:not([disabled]), [href], select:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'));
  }

  function onSessionChange(from, to) {
    if (from === to) {
      // Same-state notifications: a restart while playing, or a help dialog
      // opened over a live game that was auto-paused (it now returns to PAUSED).
      if (to === STATES.HELP_MODAL) pauseReason = nextPauseReason;
      nextPauseReason = 'user';
      return;
    }
    if (to === STATES.PLAYING) {
      startLoop();
      audio.resume();
    } else {
      stopLoop();
      els.time.textContent = formatTime(session.clock.elapsedMs);
      audio.suspend();
    }
    if (to !== STATES.PLAYING) state.drawing = false;
    renderOverlays(from, to);
    if (from === STATES.PLAYING && to === STATES.PAUSED) {
      pauseReason = nextPauseReason;
      if (pauseReason !== 'hub') postHub({ type: 'ARCADEVERSE_GAME_PAUSED' });
      els.status.textContent = 'Survey paused. The clock is stopped.';
    } else if (from === STATES.PAUSED && to === STATES.PLAYING) {
      if (pauseReason !== 'hub') postHub({ type: 'ARCADEVERSE_GAME_RESUMED' });
      pauseReason = null;
      els.status.textContent = 'Survey resumed.';
    }
    nextPauseReason = 'user';
  }

  function renderOverlays(from, to) {
    const target = els.overlays[to] || null;
    const hadOverlay = !!els.overlays[from] && from !== to;
    const underlyingOpener = to === STATES.HELP_MODAL ? document.activeElement : null;
    if (!hadOverlay && target && to !== STATES.HELP_MODAL) focusMemo.beforeOverlay = document.activeElement;
    if (to === STATES.HELP_MODAL) focusMemo.helpOpener = underlyingOpener;
    Object.keys(els.overlays).forEach((name) => {
      els.overlays[name].classList.toggle('hidden', els.overlays[name] !== target);
    });
    els.app.toggleAttribute('inert', !!target);
    if (target) {
      if (to === STATES.START) renderBest();
      if (to === STATES.GAME_OVER) renderSummary();
      let first = target.querySelector('[data-autofocus]') || focusables(target)[0];
      // Closing help hands focus back to the control that opened it.
      if (from === STATES.HELP_MODAL && isVisible(focusMemo.helpOpener) && focusMemo.helpOpener !== document.body) {
        first = focusMemo.helpOpener;
      }
      if (to !== STATES.HELP_MODAL) focusMemo.helpOpener = null;
      if (first) first.focus();
      return;
    }
    // Back to the live game: restore the focus the player had before the overlay.
    const back = focusMemo.beforeOverlay || focusMemo.helpOpener;
    focusMemo.beforeOverlay = null;
    focusMemo.helpOpener = null;
    if (isVisible(back) && back !== document.body) back.focus();
    else els.btnPause.focus();
  }

  function closeHelp() { session.closeHelp(); }

  function renderBest() {
    els.startBest.textContent = stats.runsCompleted || stats.bestStage
      ? 'Personal best: ' + stats.bestScore + ' points, quadrangle ' + stats.bestStage + ' of ' + LEVELS.length +
        ', ' + stats.runsCompleted + ' survey' + (stats.runsCompleted === 1 ? '' : 's') + ' completed' +
        (stats.bestTimeMs ? ', fastest ' + formatTime(stats.bestTimeMs) : '') + '.'
      : 'No saved surveys yet. Verify a quadrangle to set your first personal best.';
  }

  function totalScore() {
    return state.stageScores.reduce((sum, v) => sum + (v || 0), 0);
  }

  function renderSummary() {
    els.overSummary.textContent = 'Survey complete. Score ' + totalScore() + ' points in ' + formatTime(session.clock.elapsedMs) +
      '. Personal best ' + stats.bestScore + ' points' + (stats.bestTimeMs ? ', fastest ' + formatTime(stats.bestTimeMs) : '') + '.';
  }

  /* ---- keyboard map: single source for handlers and the help legend ---- */
  const KEYMAP = [
    { keys: ['p', 'Escape'], combo: 'P or Esc', label: 'Pause or resume the survey', run: () => togglePause('user') },
    { keys: ['1'], combo: '1', label: 'Select the 100 m contour', run: () => setElevation('100') },
    { keys: ['2'], combo: '2', label: 'Select the 200 m contour', run: () => setElevation('200') },
    { keys: ['3'], combo: '3', label: 'Select the 300 m contour', run: () => setElevation('300') },
    { keys: ['v'], combo: 'V', label: 'Verify contours', run: () => verify() },
    { keys: ['c'], combo: 'C', label: 'Clear sketched contours', run: () => clearStrokes() },
    { keys: ['n'], combo: 'N', label: 'Next quadrangle', run: () => nextLevel() },
    { keys: ['r'], combo: 'R', label: 'Restart the survey', run: () => restartSurvey() },
    { keys: ['m'], combo: 'M', label: 'Mute or unmute sound', run: () => setMuted(!audio.isMuted()) },
    { keys: ['h', '?'], combo: 'H or ?', label: 'Open How to Play', run: () => openHelp() },
  ];

  function buildLegend() {
    els.legendKeys.textContent = '';
    KEYMAP.forEach((entry) => {
      const dt = document.createElement('dt');
      const kbd = document.createElement('kbd');
      kbd.textContent = entry.combo;
      dt.appendChild(kbd);
      const dd = document.createElement('dd');
      dd.textContent = entry.label;
      els.legendKeys.appendChild(dt);
      els.legendKeys.appendChild(dd);
    });
  }

  function togglePause(reason) {
    nextPauseReason = reason;
    if (!session.togglePause()) nextPauseReason = 'user';
  }
  function openHelp() { session.openHelp(); }
  function setElevation(v) { els.ctrlElev.value = v; }

  /* ---- puzzle ---- */
  function elevationAt(x, y, lv) {
    const d = Math.hypot(x - lv.peakX, y - lv.peakY);
    return Math.round(350 * Math.exp(-(d * d) / (2 * lv.spread * lv.spread)));
  }

  function loadLevel(idx) {
    state.levelIdx = idx;
    state.strokes = [];
    state.drawing = false;
    state.won = false;
    els.btnNext.disabled = true;
    els.acc.textContent = '0%';
    els.status.textContent = 'Sketch contour lines around matching spot-heights.';
    draw();
  }

  function restartSurvey() {
    if (session.state === STATES.HELP_MODAL) return;
    state.stageScores = [];
    loadLevel(0);
    session.restart();
    els.time.textContent = formatTime(0);
    els.status.textContent = 'Survey restarted. Sketch contour lines around matching spot-heights.';
  }

  function clearStrokes() {
    if (session.state !== STATES.PLAYING) return;
    state.strokes = [];
    state.drawing = false;
    audio.cue('clear');
    draw();
  }

  function verify() {
    if (session.state !== STATES.PLAYING) return;
    const lv = LEVELS[state.levelIdx];
    let totalPts = 0;
    let goodPts = 0;
    for (const s of state.strokes) {
      for (const p of s.pts) {
        totalPts++;
        if (Math.abs(elevationAt(p.x, p.y, lv) - s.elev) <= 45) goodPts++;
      }
    }
    const acc = totalPts > 0 ? Math.round((goodPts / totalPts) * 100) : 0;
    els.acc.textContent = `${acc}%`;
    if (acc >= 70 && state.strokes.length >= 1) {
      state.won = true;
      const last = state.levelIdx >= LEVELS.length - 1;
      els.btnNext.disabled = last;
      els.status.textContent = `Contours verified (${acc}% accuracy)!`;
      state.stageScores[state.levelIdx] = Math.max(state.stageScores[state.levelIdx] || 0, acc);
      stats = applyRun(stats, {
        score: totalScore(), stage: state.levelIdx + 1, accuracy: acc,
        timeMs: session.tick(), completed: last,
      });
      persist();
      postHub({ type: 'ARCADEVERSE_GAME_SCORE', score: totalScore() });
      if (last) {
        audio.cue('finish');
        session.finish();
        postHub({ type: 'ARCADEVERSE_GAME_OVER', score: totalScore(), details: { score: totalScore(), isHighScore: totalScore() >= stats.bestScore } });
      } else {
        audio.cue('ok');
      }
    } else {
      audio.cue('fail');
      els.status.textContent = `Accuracy ${acc}%. Align contours closer to matching spot-heights.`;
    }
  }

  function nextLevel() {
    if (session.state !== STATES.PLAYING) return;
    if (state.won && state.levelIdx < LEVELS.length - 1) loadLevel(state.levelIdx + 1);
  }

  function pointFromEvent(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  }

  listen(canvas, 'pointerdown', (e) => {
    if (session.state !== STATES.PLAYING) return;
    state.drawing = true;
    try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* synthetic pointer */ }
    const elev = parseInt(els.ctrlElev.value, 10);
    state.strokes.push({ elev, pts: [pointFromEvent(e)] });
    audio.cue('stroke' + elev);
    draw();
  });

  listen(canvas, 'pointermove', (e) => {
    if (!state.drawing || session.state !== STATES.PLAYING) return;
    state.strokes[state.strokes.length - 1].pts.push(pointFromEvent(e));
    draw();
  });

  const endStroke = () => { state.drawing = false; };
  listen(window, 'pointerup', endStroke);
  listen(canvas, 'pointercancel', endStroke);

  listen(els.btnClear, 'click', clearStrokes);
  listen(els.btnCheck, 'click', verify);
  listen(els.btnNext, 'click', nextLevel);
  listen(els.btnHelp, 'click', openHelp);
  listen(els.btnPause, 'click', () => togglePause('user'));
  listen(els.btnSound, 'click', () => setMuted(!audio.isMuted()));
  listen(els.btnRestart, 'click', restartSurvey);
  document.querySelectorAll('[data-action]').forEach((btn) => {
    listen(btn, 'click', () => {
      const action = btn.getAttribute('data-action');
      if (action === 'begin') { session.begin(); }
      else if (action === 'resume') { togglePause('user'); }
      else if (action === 'restart') { restartSurvey(); }
      else if (action === 'help') { openHelp(); }
      else if (action === 'close-help') { closeHelp(); }
    });
  });

  /* ---- global keys, focus trap, auto pause ---- */
  listen(document, 'keydown', (e) => {
    if (e.defaultPrevented) return;
    const open = els.overlays[session.state];
    if (e.key === 'Tab' && open) {
      const items = focusables(open);
      if (!items.length) { e.preventDefault(); return; }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || !open.contains(active))) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (active === last || !open.contains(active))) { e.preventDefault(); first.focus(); }
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;

    if (session.state === STATES.HELP_MODAL) {
      if (key === 'Escape' || key === 'h' || key === '?') { e.preventDefault(); closeHelp(); }
      return;
    }
    if (session.state === STATES.START || session.state === STATES.GAME_OVER) {
      if (key === 'r' && session.state === STATES.GAME_OVER) { e.preventDefault(); restartSurvey(); }
      return;
    }
    const tag = e.target && e.target.tagName;
    const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
    const entry = KEYMAP.find((k) => k.keys.indexOf(key) !== -1);
    if (!entry) return;
    if (typing && key !== 'p' && key !== 'Escape') return;
    e.preventDefault();
    entry.run();
  });

  listen(document, 'visibilitychange', () => {
    if (document.hidden) { nextPauseReason = 'auto'; if (!session.autoPause()) nextPauseReason = 'user'; }
  });
  listen(window, 'blur', () => {
    nextPauseReason = 'auto';
    if (!session.autoPause()) nextPauseReason = 'user';
  });

  /* ---- hub messages (only from the embedding page) ---- */
  function teardown() {
    stopLoop();
    audio.close();
    persist();
    lifetime.abort();
  }

  listen(window, 'message', (e) => {
    if (root.parent !== root && e.source !== root.parent) return;
    const data = e.data;
    if (!data || typeof data !== 'object') return;
    if (data.type === 'ARCADEVERSE_TEARDOWN') { teardown(); return; }
    if (data.type === 'ARCADEVERSE_PAUSE') { nextPauseReason = 'hub'; if (!session.pause()) nextPauseReason = 'user'; return; }
    if (data.type === 'ARCADEVERSE_RESUME') {
      if (session.state === STATES.PAUSED && pauseReason === 'hub') session.resume();
      return;
    }
    const cfg = parseHubAudio(data);
    if (cfg) {
      if (typeof cfg.volume === 'number') { audio.setVolume(cfg.volume); stats.volume = audio.getVolume(); }
      if (typeof cfg.muted === 'boolean') audio.setMuted(cfg.muted);
      stats.muted = audio.isMuted();
      persist();
      renderSound();
    }
  });
  listen(window, 'pagehide', persist);

  function draw() {
    const lv = LEVELS[state.levelIdx];
    els.level.textContent = `${lv.id} / ${LEVELS.length}`;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#0a100d';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Spot heights
    ctx.font = '12px monospace';
    for (let y = 60; y <= 440; y += 75) {
      for (let x = 70; x <= 690; x += 95) {
        const el = elevationAt(x, y, lv);
        ctx.fillStyle = el >= 250 ? '#fbbf24' : el >= 150 ? '#34d399' : '#64748b';
        ctx.fillText(String(el), x, y);
      }
    }

    // Strokes
    const colors = { 100: '#38bdf8', 200: '#34d399', 300: '#fbbf24' };
    for (const s of state.strokes) {
      ctx.strokeStyle = colors[s.elev] || '#34d399';
      ctx.lineWidth = 3;
      ctx.beginPath();
      s.pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.stroke();
    }

    // Cross-section profile
    pCtx.fillStyle = '#0a100d';
    pCtx.fillRect(0, 0, pCanvas.width, pCanvas.height);
    pCtx.strokeStyle = '#34d399';
    pCtx.lineWidth = 2;
    pCtx.beginPath();
    for (let x = 0; x < pCanvas.width; x += 4) {
      const worldX = (x / pCanvas.width) * canvas.width;
      const el = elevationAt(worldX, lv.peakY, lv);
      const py = pCanvas.height - 15 - (el / 380) * 110;
      if (x === 0) pCtx.moveTo(x, py);
      else pCtx.lineTo(x, py);
    }
    pCtx.stroke();
  }

  buildLegend();
  renderSound();
  loadLevel(0);
  els.time.textContent = formatTime(0);
  renderOverlays(STATES.START, STATES.START);
  // Ask the hub for its current mute / volume; standalone pages simply get no answer.
  postHub({ type: 'ARCADEVERSE_REQUEST_AUDIO_CONFIG' });
})(typeof window !== 'undefined' ? window : globalThis);
