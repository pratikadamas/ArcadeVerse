(function () {
  'use strict';

  // ---------------------------------------------------------------------
  // Constants
  // ---------------------------------------------------------------------
  const COLS = 7;
  const START_TIME_MS = 60000;
  const MAX_TIME_MS = 90000;
  const SOLVE_BONUS_MS = 8000;
  const MAX_TICK_MS = 1000;
  const TICK_INTERVAL_MS = 250;
  const FEEDBACK_MS = 700;
  const KEY_FLASH_MS = 320;
  const STORAGE_KEY = 'arcadeverse.abacus-master.stats';
  const SCHEMA_VERSION = 1;
  const DEFAULT_HINT = 'Complement Hint: Flick beads toward the center reckoning bar.';
  const COUNTER_CAP = 1000000000;

  // ---------------------------------------------------------------------
  // Session finite-state machine
  // START -> PLAYING -> PAUSED -> HELP_MODAL -> GAME_OVER
  // HELP_MODAL remembers the state it was opened from and returns to it.
  // ---------------------------------------------------------------------
  const STATES = Object.freeze({
    START: 'START',
    PLAYING: 'PLAYING',
    PAUSED: 'PAUSED',
    HELP_MODAL: 'HELP_MODAL',
    GAME_OVER: 'GAME_OVER',
  });

  const RETURN = '@return';
  const TRANSITIONS = Object.freeze({
    START: { start: 'PLAYING', help: 'HELP_MODAL' },
    PLAYING: { pause: 'PAUSED', help: 'HELP_MODAL', timeup: 'GAME_OVER', restart: 'PLAYING' },
    PAUSED: { resume: 'PLAYING', help: 'HELP_MODAL', restart: 'PLAYING' },
    HELP_MODAL: { close: RETURN },
    GAME_OVER: { restart: 'PLAYING', zen: 'PLAYING', help: 'HELP_MODAL' },
  });

  class SessionFSM {
    constructor(initial) {
      this.state = initial || STATES.START;
      this.returnTo = null;
      this.listeners = [];
    }

    can(event) {
      const row = TRANSITIONS[this.state];
      return !!row && Object.prototype.hasOwnProperty.call(row, event);
    }

    onChange(fn) {
      this.listeners.push(fn);
      return () => {
        const i = this.listeners.indexOf(fn);
        if (i >= 0) this.listeners.splice(i, 1);
      };
    }

    send(event) {
      if (!this.can(event)) return false;
      const from = this.state;
      let to = TRANSITIONS[from][event];
      if (to === RETURN) {
        to = this.returnTo || STATES.PLAYING;
        this.returnTo = null;
      } else if (to === STATES.HELP_MODAL) {
        this.returnTo = from;
      }
      this.state = to;
      this.listeners.slice().forEach((fn) => fn(to, from, event));
      return true;
    }

    clear() {
      this.listeners.length = 0;
    }
  }

  // ---------------------------------------------------------------------
  // Session clock: only advances while running. Resuming drops the last
  // timestamp, so the first tick after a pause measures nothing and the
  // time spent frozen never leaks into the countdown or the cooldowns.
  // ---------------------------------------------------------------------
  class SessionClock {
    constructor() {
      this.running = false;
      this.lastTs = null;
      this.elapsedMs = 0;
      this.timers = [];
      this.nextId = 1;
    }

    resume() {
      this.running = true;
      this.lastTs = null;
    }

    pause() {
      this.running = false;
      this.lastTs = null;
    }

    tick(now) {
      if (!this.running) return 0;
      if (this.lastTs === null) {
        this.lastTs = now;
        return 0;
      }
      let dt = now - this.lastTs;
      this.lastTs = now;
      if (!(dt > 0)) return 0;
      if (dt > MAX_TICK_MS) dt = MAX_TICK_MS;
      this.elapsedMs += dt;
      const due = [];
      this.timers = this.timers.filter((t) => {
        t.left -= dt;
        if (t.left <= 0) {
          due.push(t);
          return false;
        }
        return true;
      });
      due.forEach((t) => t.fn());
      return dt;
    }

    after(ms, fn) {
      const id = this.nextId++;
      this.timers.push({ id, left: ms, fn });
      return id;
    }

    cancel(id) {
      this.timers = this.timers.filter((t) => t.id !== id);
    }

    clear() {
      this.timers.length = 0;
    }

    reset() {
      this.clear();
      this.elapsedMs = 0;
      this.lastTs = null;
    }
  }

  // ---------------------------------------------------------------------
  // Versioned personal stats with schema validation
  // ---------------------------------------------------------------------
  function toCounter(value, min) {
    const n = Number(value);
    if (!Number.isFinite(n)) return min;
    return Math.min(COUNTER_CAP, Math.max(min, Math.floor(n)));
  }

  function toVolume(value, fallback) {
    const n = Number(value);
    if (typeof value === 'boolean' || value === null || !Number.isFinite(n)) return fallback;
    return Math.min(1, Math.max(0, n));
  }

  function defaultStats() {
    return { v: SCHEMA_VERSION, bestScore: 0, bestWave: 1, bestStreak: 0, runs: 0, muted: false, volume: 1 };
  }

  // Returns a clean stats object, or null when the input is not a valid v1 record.
  function sanitizeStats(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    if (raw.v !== SCHEMA_VERSION) return null;
    return {
      v: SCHEMA_VERSION,
      bestScore: toCounter(raw.bestScore, 0),
      bestWave: toCounter(raw.bestWave, 1),
      bestStreak: toCounter(raw.bestStreak, 0),
      runs: toCounter(raw.runs, 0),
      muted: raw.muted === true,
      volume: toVolume(raw.volume, 1),
    };
  }

  class StatsStore {
    // storageProvider returns a Storage-like object or throws (blocked storage).
    constructor(storageProvider, key) {
      this.provider = storageProvider;
      this.key = key || STORAGE_KEY;
      this.data = defaultStats();
      this.persistent = true;
      this.recovered = false;
    }

    storage() {
      try {
        return this.provider() || null;
      } catch (_) {
        return null;
      }
    }

    load() {
      this.data = defaultStats();
      this.recovered = false;
      const store = this.storage();
      if (!store) {
        this.persistent = false;
        return this.data;
      }
      let text = null;
      try {
        text = store.getItem(this.key);
      } catch (_) {
        this.persistent = false;
        return this.data;
      }
      if (text === null || text === undefined) return this.data;
      try {
        const clean = sanitizeStats(JSON.parse(text));
        if (clean) this.data = clean;
        else this.recovered = true;
      } catch (_) {
        this.recovered = true;
      }
      return this.data;
    }

    save() {
      const store = this.storage();
      if (!store) {
        this.persistent = false;
        return false;
      }
      try {
        store.setItem(this.key, JSON.stringify(this.data));
        this.persistent = true;
        return true;
      } catch (_) {
        this.persistent = false;
        return false;
      }
    }

    // Folds a finished or in-progress run into the personal bests.
    // Returns true when the best score was beaten.
    noteProgress(score, wave, streak) {
      const d = this.data;
      let beaten = false;
      if (score > d.bestScore) {
        d.bestScore = toCounter(score, 0);
        beaten = true;
      }
      if (wave > d.bestWave) d.bestWave = toCounter(wave, 1);
      if (streak > d.bestStreak) d.bestStreak = toCounter(streak, 0);
      this.save();
      return beaten;
    }

    completeRun() {
      this.data.runs = toCounter(this.data.runs + 1, 0);
      this.save();
    }

    setAudio(muted, volume) {
      this.data.muted = muted === true;
      this.data.volume = toVolume(volume, this.data.volume);
      this.save();
    }
  }

  // ---------------------------------------------------------------------
  // Audio gate: one AudioContext that is suspended whenever the session is
  // not PLAYING and that honours the hub mute / master volume.
  // ---------------------------------------------------------------------
  class AudioGate {
    constructor(factory) {
      this.factory = factory;
      this.ctx = null;
      this.muted = false;
      this.volume = 1;
      this.frozen = true;
    }

    get gain() {
      return this.muted ? 0 : this.volume;
    }

    setMuted(muted) {
      this.muted = muted === true;
    }

    setVolume(volume) {
      this.volume = toVolume(volume, this.volume);
    }

    ensure() {
      if (this.ctx && this.ctx.state !== 'closed') return this.ctx;
      this.ctx = null;
      if (!this.factory) return null;
      try {
        this.ctx = this.factory();
      } catch (_) {
        this.ctx = null;
      }
      return this.ctx;
    }

    suspend() {
      this.frozen = true;
      const ctx = this.ctx;
      if (ctx && ctx.state === 'running' && typeof ctx.suspend === 'function') {
        try {
          const p = ctx.suspend();
          if (p && typeof p.catch === 'function') p.catch(() => {});
        } catch (_) { /* ignore */ }
      }
    }

    resume() {
      this.frozen = false;
      const ctx = this.ctx;
      if (ctx && ctx.state === 'suspended' && typeof ctx.resume === 'function') {
        try {
          const p = ctx.resume();
          if (p && typeof p.catch === 'function') p.catch(() => {});
        } catch (_) { /* ignore */ }
      }
    }

    close() {
      const ctx = this.ctx;
      this.ctx = null;
      this.frozen = true;
      if (ctx && ctx.state !== 'closed' && typeof ctx.close === 'function') {
        try {
          const p = ctx.close();
          if (p && typeof p.catch === 'function') p.catch(() => {});
        } catch (_) { /* ignore */ }
      }
    }

    playClack() {
      if (this.frozen || this.gain <= 0) return false;
      const ctx = this.ensure();
      if (!ctx) return false;
      if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
        try {
          const p = ctx.resume();
          if (p && typeof p.catch === 'function') p.catch(() => {});
        } catch (_) { /* ignore */ }
      }
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(520, t);
      osc.frequency.exponentialRampToValueAtTime(160, t + 0.045);
      gain.gain.setValueAtTime(0.14 * this.gain, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(t + 0.055);
      return true;
    }
  }

  // ---------------------------------------------------------------------
  // Lifecycle registry: every listener, interval and timeout is recorded so
  // ARCADEVERSE_TEARDOWN can release all of them in one call.
  // ---------------------------------------------------------------------
  class Lifecycle {
    constructor() {
      this.disposers = [];
      this.disposed = false;
    }

    listen(target, type, fn, options) {
      target.addEventListener(type, fn, options);
      this.disposers.push(() => target.removeEventListener(type, fn, options));
    }

    interval(fn, ms) {
      const id = setInterval(fn, ms);
      this.disposers.push(() => clearInterval(id));
      return id;
    }

    timeout(fn, ms) {
      const dispose = () => clearTimeout(id);
      const id = setTimeout(() => {
        const i = this.disposers.indexOf(dispose);
        if (i >= 0) this.disposers.splice(i, 1);
        fn();
      }, ms);
      this.disposers.push(dispose);
      return id;
    }

    onDispose(fn) {
      this.disposers.push(fn);
    }

    dispose() {
      if (this.disposed) return;
      this.disposed = true;
      while (this.disposers.length) {
        const fn = this.disposers.pop();
        try { fn(); } catch (_) { /* ignore */ }
      }
    }
  }

  // ---------------------------------------------------------------------
  // Pure helpers
  // ---------------------------------------------------------------------
  function columnsToValue(heaven, earth) {
    let total = 0;
    for (let c = 0; c < COLS; c++) {
      const digit = (heaven[c] ? 5 : 0) + earth[c];
      total += digit * Math.pow(10, COLS - 1 - c);
    }
    return total;
  }

  function formatSeconds(ms) {
    return `${Math.max(0, Math.ceil(ms / 1000))}s`;
  }

  function clampVolumeMessage(data, current) {
    // Accepts the hub ARCADEVERSE_AUDIO_CONFIG / ARCADEVERSE_VOLUME_SYNC payloads.
    const next = { muted: current.muted, volume: current.volume };
    if (!data || typeof data !== 'object') return next;
    if (typeof data.muted === 'boolean') next.muted = data.muted;
    if (typeof data.volume === 'number' && Number.isFinite(data.volume)) {
      next.volume = toVolume(data.volume, current.volume);
    } else if (typeof data.gain === 'number' && Number.isFinite(data.gain) && typeof data.muted !== 'boolean') {
      next.volume = toVolume(data.gain, current.volume);
      next.muted = data.gain <= 0;
    }
    return next;
  }

  const api = {
    COLS,
    STATES,
    TRANSITIONS,
    SessionFSM,
    SessionClock,
    StatsStore,
    AudioGate,
    Lifecycle,
    sanitizeStats,
    defaultStats,
    columnsToValue,
    clampVolumeMessage,
    STORAGE_KEY,
    SCHEMA_VERSION,
    START_TIME_MS,
    MAX_TIME_MS,
    SOLVE_BONUS_MS,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof document === 'undefined' || !document.getElementById('soroban-board')) return;

  // ---------------------------------------------------------------------
  // Browser boot
  // ---------------------------------------------------------------------
  const life = new Lifecycle();
  const fsm = new SessionFSM(STATES.START);
  const clock = new SessionClock();
  const stats = new StatsStore(() => window.localStorage, STORAGE_KEY);
  const audio = new AudioGate(() => {
    const AudioC = window.AudioContext || window.webkitAudioContext;
    return AudioC ? new AudioC() : null;
  });

  const state = {
    heaven: new Array(COLS).fill(false),
    earth: new Array(COLS).fill(0),
    wave: 1,
    score: 0,
    streak: 0,
    newBest: false,
    timeMs: START_TIME_MS,
    zen: false,
    target: 42,
    exprText: '14 + 28 = ?',
    summary: '',
  };
  let pauseReason = 'user';
  let torn = false;
  let shownSeconds = -1;

  const $ = (id) => document.getElementById(id);
  const els = {
    app: document.querySelector('.app'),
    board: $('soroban-board'),
    wave: $('hud-wave'),
    score: $('hud-score'),
    best: $('hud-best'),
    time: $('hud-time'),
    val: $('hud-val'),
    expr: $('target-expr'),
    hint: $('carry-hint'),
    btnMode: $('btn-mode'),
    btnClear: $('btn-clear'),
    btnCheck: $('btn-check'),
    btnHelp: $('btn-help'),
    btnPause: $('btn-pause'),
    btnMute: $('btn-mute'),
    helpModal: $('help-modal'),
    btnCloseHelp: $('btn-close-help'),
    startOverlay: $('start-overlay'),
    btnStart: $('btn-start'),
    btnStartHelp: $('btn-start-help'),
    startStats: $('start-stats'),
    pauseOverlay: $('pause-overlay'),
    btnResume: $('btn-resume'),
    btnPauseRestart: $('btn-pause-restart'),
    btnPauseHelp: $('btn-pause-help'),
    volume: $('volume-range'),
    volumeOut: $('volume-out'),
    storageNote: $('storage-note'),
    overOverlay: $('over-overlay'),
    overSummary: $('over-summary'),
    btnOverRestart: $('btn-over-restart'),
    btnOverZen: $('btn-over-zen'),
    btnOverHelp: $('btn-over-help'),
  };

  const beadRefs = [];

  // ---- Overlay stack with focus trapping and focus restoration ----------
  const overlayStack = [];

  function visibleFocusables(root) {
    const sel = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    return Array.prototype.filter.call(root.querySelectorAll(sel), (el) => el.getClientRects().length > 0);
  }

  function refreshInert() {
    const top = overlayStack.length - 1;
    els.app.inert = overlayStack.length > 0;
    overlayStack.forEach((entry, i) => { entry.el.inert = i !== top; });
  }

  function focusFallback() {
    const bead = els.board.querySelector('button');
    if (bead) bead.focus();
  }

  function openOverlay(el) {
    if (overlayStack.some((e) => e.el === el)) return;
    const opener = document.activeElement && document.activeElement !== document.body ? document.activeElement : null;
    overlayStack.push({ el, opener });
    el.classList.remove('hidden');
    el.removeAttribute('aria-hidden');
    refreshInert();
    const list = visibleFocusables(el);
    const auto = el.querySelector('[data-autofocus]');
    const target = auto || list[0] || el.querySelector('.modal-content');
    if (target) target.focus();
  }

  function closeOverlay(el) {
    const i = overlayStack.findIndex((e) => e.el === el);
    if (i < 0) return;
    const entry = overlayStack.splice(i, 1)[0];
    el.classList.add('hidden');
    el.setAttribute('aria-hidden', 'true');
    el.inert = false;
    refreshInert();
    if (overlayStack.length === 0 || i === overlayStack.length) {
      const back = entry.opener;
      if (back && back.isConnected && back.getClientRects().length > 0 && !back.disabled) back.focus();
      else if (overlayStack.length === 0) focusFallback();
    }
  }

  function trapTab(e) {
    if (e.key !== 'Tab' || overlayStack.length === 0) return;
    const top = overlayStack[overlayStack.length - 1].el;
    const list = visibleFocusables(top);
    if (list.length === 0) {
      e.preventDefault();
      return;
    }
    const first = list[0];
    const last = list[list.length - 1];
    const active = document.activeElement;
    if (!top.contains(active)) {
      e.preventDefault();
      first.focus();
    } else if (e.shiftKey && active === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && active === last) {
      e.preventDefault();
      first.focus();
    }
  }

  function syncOverlays() {
    const base = fsm.state === STATES.HELP_MODAL ? fsm.returnTo : fsm.state;
    const wanted = [];
    if (base === STATES.START) wanted.push(els.startOverlay);
    if (base === STATES.PAUSED) wanted.push(els.pauseOverlay);
    if (base === STATES.GAME_OVER) wanted.push(els.overOverlay);
    if (fsm.state === STATES.HELP_MODAL) wanted.push(els.helpModal);
    for (let i = overlayStack.length - 1; i >= 0; i--) {
      if (wanted.indexOf(overlayStack[i].el) < 0) closeOverlay(overlayStack[i].el);
    }
    wanted.forEach((el) => openOverlay(el));
  }

  // ---- Hub messaging -----------------------------------------------------
  function postParent(message) {
    try {
      if (window.parent && window.parent !== window) window.parent.postMessage(message, '*');
    } catch (_) { /* ignore */ }
  }

  // ---- Rendering ----------------------------------------------------------
  function beadLabel(c, kind, n) {
    const place = Math.pow(10, COLS - 1 - c).toLocaleString();
    return kind === 'heaven' ? `Column ${place}s, heaven bead, worth 5` : `Column ${place}s, earth bead ${n}`;
  }

  function buildBoard() {
    els.board.innerHTML = '';
    for (let c = 0; c < COLS; c++) {
      const colEl = document.createElement('div');
      colEl.className = 'soroban-col';

      const digitEl = document.createElement('div');
      digitEl.className = 'col-digit';
      colEl.appendChild(digitEl);

      const hDeck = document.createElement('div');
      hDeck.className = 'heaven-deck';
      const hBead = document.createElement('button');
      hBead.type = 'button';
      hBead.className = 'bead';
      hBead.title = 'Heaven bead (5)';
      hBead.setAttribute('aria-label', beadLabel(c, 'heaven'));
      hBead.addEventListener('click', () => {
        if (fsm.state !== STATES.PLAYING) return;
        state.heaven[c] = !state.heaven[c];
        audio.playClack();
        renderBoard();
      });
      hDeck.appendChild(hBead);
      colEl.appendChild(hDeck);

      const bar = document.createElement('div');
      bar.className = 'reckoning-bar';
      colEl.appendChild(bar);

      const eDeck = document.createElement('div');
      eDeck.className = 'earth-deck';
      const earthBeads = [];
      for (let e = 1; e <= 4; e++) {
        const eBead = document.createElement('button');
        eBead.type = 'button';
        eBead.className = 'bead';
        eBead.title = `Earth bead (${e})`;
        eBead.setAttribute('aria-label', beadLabel(c, 'earth', e));
        eBead.addEventListener('click', () => {
          if (fsm.state !== STATES.PLAYING) return;
          state.earth[c] = state.earth[c] === e ? e - 1 : e;
          audio.playClack();
          renderBoard();
        });
        eDeck.appendChild(eBead);
        earthBeads.push(eBead);
      }
      colEl.appendChild(eDeck);
      els.board.appendChild(colEl);
      beadRefs.push({ digitEl, hBead, earthBeads });
    }
  }

  function renderHud() {
    els.wave.textContent = String(state.wave);
    els.score.textContent = String(state.score);
    els.best.textContent = String(Math.max(stats.data.bestScore, state.score));
    els.time.textContent = state.zen ? 'ZEN' : formatSeconds(state.timeMs);
    shownSeconds = Math.ceil(state.timeMs / 1000);
  }

  function renderBoard() {
    for (let c = 0; c < COLS; c++) {
      const ref = beadRefs[c];
      ref.digitEl.textContent = String((state.heaven[c] ? 5 : 0) + state.earth[c]);
      const hOn = !!state.heaven[c];
      ref.hBead.classList.toggle('active', hOn);
      ref.hBead.setAttribute('aria-pressed', hOn ? 'true' : 'false');
      ref.earthBeads.forEach((b, i) => {
        const on = state.earth[c] >= i + 1;
        b.classList.toggle('active', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    }
    els.val.textContent = columnsToValue(state.heaven, state.earth).toLocaleString();
    renderHud();
  }

  function renderAudioControls() {
    els.btnMute.setAttribute('aria-pressed', audio.muted ? 'true' : 'false');
    els.btnMute.setAttribute('aria-label', audio.muted ? 'Sound off. Press to unmute' : 'Sound on. Press to mute');
    const pct = Math.round(audio.volume * 100);
    els.volume.value = String(pct);
    els.volumeOut.textContent = `${pct}%`;
  }

  function statsLine() {
    const d = stats.data;
    return `Best score ${d.bestScore}, best wave ${d.bestWave}, best streak ${d.bestStreak}, runs completed ${d.runs}.`;
  }

  function renderStatsText() {
    els.startStats.textContent = statsLine();
    els.storageNote.hidden = stats.persistent && !stats.recovered;
    els.storageNote.textContent = stats.recovered
      ? 'Saved stats were unreadable and have been reset.'
      : 'Progress cannot be saved in this browser, so stats last for this visit only.';
  }

  function setMode(zen) {
    state.zen = zen;
    if (!zen && state.timeMs <= 0) state.timeMs = START_TIME_MS;
    els.btnMode.textContent = zen ? 'Mode: Zen' : 'Mode: Timed';
    renderHud();
  }

  // ---- Game rules (unchanged from the original puzzle) ---------------------
  function nextProblem() {
    const maxN = Math.min(9999, 25 + state.wave * 35);
    const a = Math.floor(Math.random() * maxN) + 5;
    const b = Math.floor(Math.random() * maxN) + 3;
    const op = state.wave % 3 === 0 ? '*' : state.wave % 2 === 0 ? '-' : '+';
    if (op === '+') {
      state.target = a + b;
      state.exprText = `${a} + ${b} = ?`;
    } else if (op === '-') {
      const hi = Math.max(a, b);
      const lo = Math.min(a, b);
      state.target = hi - lo;
      state.exprText = `${hi} - ${lo} = ?`;
    } else {
      const x = (a % 25) + 2;
      const y = (b % 19) + 2;
      state.target = x * y;
      state.exprText = `${x} x ${y} = ?`;
    }
    els.expr.textContent = state.exprText;
  }

  function clearBeads() {
    state.heaven.fill(false);
    state.earth.fill(0);
  }

  function boardFlash(cls) {
    els.board.classList.remove('solved', 'missed');
    els.board.classList.add(cls);
    // Game-time cooldown: it freezes while paused instead of expiring in the background.
    clock.after(FEEDBACK_MS, () => els.board.classList.remove(cls));
  }

  function submitAnswer() {
    if (fsm.state !== STATES.PLAYING) return;
    const val = columnsToValue(state.heaven, state.earth);
    if (val === state.target) {
      state.score += 100 * state.wave;
      state.wave += 1;
      state.streak += 1;
      state.timeMs = Math.min(MAX_TIME_MS, state.timeMs + SOLVE_BONUS_MS);
      els.hint.textContent = 'Exact match! Next arithmetic wave loaded.';
      clearBeads();
      nextProblem();
      if (stats.noteProgress(state.score, state.wave, state.streak)) state.newBest = true;
      boardFlash('solved');
    } else {
      const diff = state.target - val;
      state.streak = 0;
      els.hint.textContent = `Current Soroban is ${diff > 0 ? 'below' : 'above'} target by ${Math.abs(diff)}.`;
      boardFlash('missed');
    }
    renderBoard();
  }

  function resetRun() {
    clock.reset();
    els.board.classList.remove('solved', 'missed');
    state.wave = 1;
    state.score = 0;
    state.streak = 0;
    state.timeMs = START_TIME_MS;
    state.summary = '';
    state.newBest = false;
    clearBeads();
    els.hint.textContent = DEFAULT_HINT;
    nextProblem();
    renderBoard();
  }

  function finishRun() {
    const beaten = stats.noteProgress(state.score, state.wave, state.streak) || state.newBest;
    stats.completeRun();
    state.summary = `Time up. Final score ${state.score}, reached wave ${state.wave}, best streak this run ${state.streak}. `
      + (beaten ? 'New personal best. ' : '') + statsLine();
    els.overSummary.textContent = state.summary;
    els.hint.textContent = `Time up! Final score: ${state.score}.`;
    renderStatsText();
  }

  // ---- Session transitions -------------------------------------------------
  function onTransition(to, from, event) {
    if (event === 'start' || event === 'restart') resetRun();
    if (event === 'zen') {
      setMode(true);
      els.hint.textContent = 'Zen mode: no timer. Keep solving at your own pace.';
    }
    if (event === 'timeup') finishRun();

    if (to === STATES.PLAYING) {
      clock.resume();
      audio.resume();
    } else {
      clock.pause();
      audio.suspend();
    }
    document.body.setAttribute('data-session', to);
    els.btnPause.setAttribute('aria-pressed', to === STATES.PAUSED ? 'true' : 'false');
    syncOverlays();

    if (to === STATES.PAUSED && from === STATES.PLAYING && pauseReason !== 'hub') {
      postParent({ type: 'ARCADEVERSE_GAME_PAUSED' });
    } else if (to === STATES.PLAYING && from === STATES.PAUSED && pauseReason !== 'hub') {
      postParent({ type: 'ARCADEVERSE_GAME_RESUMED' });
    }
  }

  function pauseGame(reason) {
    if (fsm.state !== STATES.PLAYING) return false;
    pauseReason = reason;
    return fsm.send('pause');
  }

  function resumeGame() {
    if (fsm.state !== STATES.PAUSED) return false;
    return fsm.send('resume');
  }

  function togglePause() {
    if (fsm.state === STATES.PLAYING) pauseGame('user');
    else if (fsm.state === STATES.PAUSED) resumeGame();
  }

  function toggleHelp() {
    if (fsm.state === STATES.HELP_MODAL) fsm.send('close');
    else fsm.send('help');
  }

  function restartGame() {
    pauseReason = 'user';
    fsm.send('restart');
  }

  function setAudio(muted, volume, persist) {
    audio.setMuted(muted);
    audio.setVolume(volume);
    if (persist) stats.setAudio(audio.muted, audio.volume);
    renderAudioControls();
  }

  function toggleMute() {
    setAudio(!audio.muted, audio.volume, true);
  }

  // ---- Live keybind legend ---------------------------------------------------
  function flashKey(key) {
    const hits = document.querySelectorAll(`.legend kbd[data-key="${key}"]`);
    Array.prototype.forEach.call(hits, (el) => {
      el.classList.add('kbd-hit');
      life.timeout(() => el.classList.remove('kbd-hit'), KEY_FLASH_MS);
    });
  }

  // ---- Input -----------------------------------------------------------------
  function onKeyDown(e) {
    if (torn) return;
    trapTab(e);
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (['Escape', 'p', 'r', 'h', '?', 'm'].indexOf(k) >= 0) flashKey(k === '?' ? 'h' : k);
    if (e.repeat) return;
    if (k === 'Escape') {
      if (fsm.state === STATES.HELP_MODAL) fsm.send('close');
      else togglePause();
      e.preventDefault();
    } else if (k === 'p') {
      togglePause();
      e.preventDefault();
    } else if (k === 'r') {
      if (fsm.state !== STATES.START && fsm.state !== STATES.HELP_MODAL) restartGame();
      e.preventDefault();
    } else if (k === 'h' || k === '?') {
      toggleHelp();
      e.preventDefault();
    } else if (k === 'm') {
      toggleMute();
      e.preventDefault();
    }
  }

  function autoPause() {
    if (torn) return;
    pauseGame('blur');
  }

  function onVisibility() {
    if (document.hidden) autoPause();
  }

  function onMessage(e) {
    if (torn || !e || !e.data || typeof e.data !== 'object') return;
    if (e.source !== window.parent && e.source !== window) return;
    switch (e.data.type) {
      case 'ARCADEVERSE_PAUSE':
        pauseGame('hub');
        break;
      case 'ARCADEVERSE_RESUME':
        if (pauseReason === 'hub') resumeGame();
        break;
      case 'ARCADEVERSE_AUDIO_CONFIG':
      case 'ARCADEVERSE_VOLUME_SYNC': {
        const next = clampVolumeMessage(e.data, { muted: audio.muted, volume: audio.volume });
        setAudio(next.muted, next.volume, true);
        break;
      }
      case 'ARCADEVERSE_TEARDOWN':
        teardown();
        break;
      default:
        break;
    }
  }

  function teardown() {
    if (torn) return;
    torn = true;
    audio.close();
    clock.reset();
    fsm.clear();
    life.dispose();
    overlayStack.length = 0;
  }

  function tick() {
    const dt = clock.tick(typeof performance !== 'undefined' ? performance.now() : Date.now());
    if (dt <= 0 || state.zen) return;
    if (state.timeMs > 0) {
      state.timeMs = Math.max(0, state.timeMs - dt);
      if (Math.ceil(state.timeMs / 1000) !== shownSeconds) els.time.textContent = formatSeconds(state.timeMs);
      shownSeconds = Math.ceil(state.timeMs / 1000);
      if (state.timeMs === 0) fsm.send('timeup');
    }
  }

  // ---- Wiring ------------------------------------------------------------------
  buildBoard();
  stats.load();
  setAudio(stats.data.muted, stats.data.volume, false);
  nextProblem();
  renderBoard();
  renderStatsText();
  document.body.setAttribute('data-session', fsm.state);

  fsm.onChange(onTransition);

  life.listen(els.btnClear, 'click', () => {
    if (fsm.state !== STATES.PLAYING) return;
    clearBeads();
    renderBoard();
  });
  life.listen(els.btnCheck, 'click', submitAnswer);
  life.listen(els.btnMode, 'click', () => {
    setMode(!state.zen);
  });
  life.listen(els.btnHelp, 'click', () => fsm.send('help'));
  life.listen(els.btnCloseHelp, 'click', () => fsm.send('close'));
  life.listen(els.btnPause, 'click', togglePause);
  life.listen(els.btnMute, 'click', toggleMute);
  life.listen(els.btnStart, 'click', () => { pauseReason = 'user'; fsm.send('start'); });
  life.listen(els.btnStartHelp, 'click', () => fsm.send('help'));
  life.listen(els.btnResume, 'click', resumeGame);
  life.listen(els.btnPauseRestart, 'click', restartGame);
  life.listen(els.btnPauseHelp, 'click', () => fsm.send('help'));
  life.listen(els.btnOverRestart, 'click', restartGame);
  life.listen(els.btnOverZen, 'click', () => fsm.send('zen'));
  life.listen(els.btnOverHelp, 'click', () => fsm.send('help'));
  life.listen(els.volume, 'input', () => setAudio(audio.muted, Number(els.volume.value) / 100, true));
  life.listen(document, 'keydown', onKeyDown, true);
  life.listen(document, 'visibilitychange', onVisibility);
  life.listen(window, 'blur', autoPause);
  life.listen(window, 'message', onMessage);
  life.interval(tick, TICK_INTERVAL_MS);
  life.onDispose(() => { els.app.inert = false; });

  openOverlay(els.startOverlay);
  postParent({ type: 'ARCADEVERSE_REQUEST_AUDIO_CONFIG' });
})();
