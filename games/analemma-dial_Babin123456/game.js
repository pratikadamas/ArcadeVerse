(function () {
  'use strict';

  // ---------------------------------------------------------------------
  // Constants
  // ---------------------------------------------------------------------
  const PUZZLES = [
    { lat: 48, eot: 6 }, { lat: 51, eot: -12 }, { lat: 35, eot: 14 }, { lat: 60, eot: -4 },
    { lat: 23, eot: 9 }, { lat: 42, eot: -15 }, { lat: 55, eot: 3 }, { lat: 15, eot: -8 },
    { lat: 66, eot: 11 }, { lat: 30, eot: -2 },
  ];
  const DEFAULT_LAT = 30;
  const DEFAULT_OFF = 0;
  const ALIGN_THRESHOLD = 95;
  const SOLVE_POINTS = 100;
  const MAX_SPEED_BONUS = 100;
  const MAX_TICK_MS = 1000;
  const TICK_INTERVAL_MS = 250;
  const FEEDBACK_MS = 700;
  const KEY_FLASH_MS = 320;
  const SLIDER_TICK_GAP_MS = 70;
  const STORAGE_KEY = 'arcadeverse.analemma-dial.stats';
  const SCHEMA_VERSION = 1;
  const COUNTER_CAP = 1000000000;
  const START_STATUS = 'Match both sliders to the targets until alignment reaches 95% or more.';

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
    PLAYING: { pause: 'PAUSED', help: 'HELP_MODAL', finish: 'GAME_OVER', restart: 'PLAYING' },
    PAUSED: { resume: 'PLAYING', help: 'HELP_MODAL', restart: 'PLAYING' },
    HELP_MODAL: { close: RETURN },
    GAME_OVER: { restart: 'PLAYING', practice: 'PLAYING', help: 'HELP_MODAL' },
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
    if (typeof value === 'boolean' || value === null || !Number.isFinite(n)) return min;
    return Math.min(COUNTER_CAP, Math.max(min, Math.floor(n)));
  }

  function toVolume(value, fallback) {
    const n = Number(value);
    if (typeof value === 'boolean' || value === null || !Number.isFinite(n)) return fallback;
    return Math.min(1, Math.max(0, n));
  }

  function defaultStats() {
    return { v: SCHEMA_VERSION, bestScore: 0, bestStage: 0, bestStreak: 0, bestTimeMs: 0, runs: 0, muted: false, volume: 1 };
  }

  // Returns a clean stats object, or null when the input is not a valid v1 record.
  function sanitizeStats(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    if (raw.v !== SCHEMA_VERSION) return null;
    return {
      v: SCHEMA_VERSION,
      bestScore: toCounter(raw.bestScore, 0),
      bestStage: Math.min(PUZZLES.length, toCounter(raw.bestStage, 0)),
      bestStreak: Math.min(PUZZLES.length, toCounter(raw.bestStreak, 0)),
      bestTimeMs: toCounter(raw.bestTimeMs, 0),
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

    // Folds a run into the personal bests. Returns true when the best score was beaten.
    noteProgress(score, stage, streak) {
      const d = this.data;
      let beaten = false;
      if (score > d.bestScore) {
        d.bestScore = toCounter(score, 0);
        beaten = true;
      }
      if (stage > d.bestStage) d.bestStage = Math.min(PUZZLES.length, toCounter(stage, 0));
      if (streak > d.bestStreak) d.bestStreak = Math.min(PUZZLES.length, toCounter(streak, 0));
      this.save();
      return beaten;
    }

    // A run is completed when all puzzles are aligned. Returns true for a new fastest time.
    completeRun(timeMs) {
      const d = this.data;
      d.runs = toCounter(d.runs + 1, 0);
      let fastest = false;
      const t = toCounter(timeMs, 0);
      if (t > 0 && (d.bestTimeMs === 0 || t < d.bestTimeMs)) {
        d.bestTimeMs = t;
        fastest = true;
      }
      this.save();
      return fastest;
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

    swallow(fn) {
      try {
        const p = fn();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } catch (_) { /* ignore */ }
    }

    suspend() {
      this.frozen = true;
      const ctx = this.ctx;
      if (ctx && ctx.state === 'running' && typeof ctx.suspend === 'function') this.swallow(() => ctx.suspend());
    }

    resume() {
      this.frozen = false;
      const ctx = this.ctx;
      if (ctx && ctx.state === 'suspended' && typeof ctx.resume === 'function') this.swallow(() => ctx.resume());
    }

    close() {
      const ctx = this.ctx;
      this.ctx = null;
      this.frozen = true;
      if (ctx && ctx.state !== 'closed' && typeof ctx.close === 'function') this.swallow(() => ctx.close());
    }

    // Plays one short glide from `from` Hz to `to` Hz at `peak` loudness (scaled by master volume).
    playTone(from, to, seconds, peak, type) {
      if (this.frozen || this.gain <= 0) return false;
      const ctx = this.ensure();
      if (!ctx) return false;
      if (ctx.state === 'suspended' && typeof ctx.resume === 'function') this.swallow(() => ctx.resume());
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(from, t);
      osc.frequency.exponentialRampToValueAtTime(to, t + seconds);
      gain.gain.setValueAtTime(peak * this.gain, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + seconds + 0.005);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(t + seconds + 0.01);
      return true;
    }

    tick() {
      return this.playTone(660, 440, 0.03, 0.05, 'triangle');
    }

    chime() {
      return this.playTone(523, 784, 0.22, 0.12, 'sine');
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
  function computeAlignment(lat, off, puzzle) {
    const err = Math.abs(lat - puzzle.lat) * 2 + Math.abs(off - puzzle.eot) * 3;
    return Math.max(0, Math.min(100, Math.round(100 - err)));
  }

  function speedBonus(puzzleMs) {
    return Math.max(0, MAX_SPEED_BONUS - Math.floor(puzzleMs / 1000));
  }

  function formatClock(ms) {
    const total = Math.max(0, Math.floor(ms / 1000));
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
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
    PUZZLES,
    STATES,
    TRANSITIONS,
    SessionFSM,
    SessionClock,
    StatsStore,
    AudioGate,
    Lifecycle,
    sanitizeStats,
    defaultStats,
    computeAlignment,
    speedBonus,
    formatClock,
    clampVolumeMessage,
    STORAGE_KEY,
    SCHEMA_VERSION,
    ALIGN_THRESHOLD,
    SOLVE_POINTS,
    MAX_SPEED_BONUS,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof document === 'undefined' || !document.getElementById('ad-lat')) return;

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

  const run = {
    idx: 0,
    score: 0,
    streak: 0,
    solved: 0,
    puzzleStartMs: 0,
    practice: false,
    aligned: false,
    newBest: false,
    summary: '',
  };
  let pauseReason = 'user';
  let torn = false;
  let lastTickSound = 0;
  let shownClock = '';

  const $ = (id) => document.getElementById(id);
  const els = {
    shell: document.querySelector('.ad-shell'),
    lat: $('ad-lat'),
    off: $('ad-off'),
    latVal: $('ad-lat-val'),
    offVal: $('ad-off-val'),
    level: $('ad-level'),
    tlat: $('ad-tlat'),
    eot: $('ad-eot'),
    align: $('ad-align'),
    alignStat: $('ad-align-stat'),
    time: $('ad-time'),
    score: $('ad-score'),
    best: $('ad-best'),
    status: $('ad-status'),
    next: $('ad-next-btn'),
    helpBtn: $('ad-help-btn'),
    pauseBtn: $('ad-pause-btn'),
    muteBtn: $('ad-mute-btn'),
    help: $('ad-modal'),
    closeHelp: $('ad-close-modal'),
    startOverlay: $('ad-start-overlay'),
    startBtn: $('ad-start-btn'),
    startHelp: $('ad-start-help'),
    startStats: $('ad-start-stats'),
    storageNote: $('ad-storage-note'),
    pauseOverlay: $('ad-pause-overlay'),
    resume: $('ad-resume-btn'),
    pauseRestart: $('ad-pause-restart'),
    pauseHelp: $('ad-pause-help'),
    volume: $('ad-volume'),
    volumeOut: $('ad-volume-out'),
    overOverlay: $('ad-over-overlay'),
    overSummary: $('ad-over-summary'),
    overRestart: $('ad-over-restart'),
    overPractice: $('ad-over-practice'),
    overHelp: $('ad-over-help'),
  };

  // ---- Overlay stack with focus trapping and focus restoration ----------
  const overlayStack = [];

  function visibleFocusables(root) {
    const sel = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    return Array.prototype.filter.call(root.querySelectorAll(sel), (el) => el.getClientRects().length > 0);
  }

  function refreshInert() {
    const top = overlayStack.length - 1;
    els.shell.inert = overlayStack.length > 0;
    overlayStack.forEach((entry, i) => { entry.el.inert = i !== top; });
  }

  function focusFallback() {
    if (els.lat) els.lat.focus();
  }

  function openOverlay(el) {
    if (overlayStack.some((e) => e.el === el)) return;
    const opener = document.activeElement && document.activeElement !== document.body ? document.activeElement : null;
    overlayStack.push({ el, opener });
    el.hidden = false;
    refreshInert();
    const auto = el.querySelector('[data-autofocus]');
    const target = auto || visibleFocusables(el)[0] || el.querySelector('.ad-modal-card');
    if (target) target.focus();
  }

  function closeOverlay(el) {
    const i = overlayStack.findIndex((e) => e.el === el);
    if (i < 0) return;
    const entry = overlayStack.splice(i, 1)[0];
    el.hidden = true;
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
    if (fsm.state === STATES.HELP_MODAL) wanted.push(els.help);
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
  function currentPuzzle() {
    return PUZZLES[run.idx];
  }

  function currentAlignment() {
    return computeAlignment(Number(els.lat.value), Number(els.off.value), currentPuzzle());
  }

  function isLastOfRun() {
    return !run.practice && run.idx === PUZZLES.length - 1;
  }

  function setStatus(text) {
    els.status.textContent = text;
  }

  function renderClock() {
    const text = run.practice ? 'Free' : formatClock(clock.elapsedMs);
    if (text !== shownClock) {
      shownClock = text;
      els.time.textContent = text;
    }
  }

  function renderHud() {
    els.score.textContent = String(run.score);
    els.best.textContent = String(Math.max(stats.data.bestScore, run.practice ? 0 : run.score));
    els.level.textContent = `${run.idx + 1} / ${PUZZLES.length}`;
    renderClock();
  }

  function update() {
    const p = currentPuzzle();
    const lat = Number(els.lat.value);
    const off = Number(els.off.value);
    els.latVal.textContent = String(lat);
    els.offVal.textContent = String(off);
    els.tlat.textContent = `${p.lat} deg`;
    els.eot.textContent = `${p.eot >= 0 ? '+' : ''}${p.eot} min`;
    const align = computeAlignment(lat, off, p);
    els.align.textContent = `${align}%`;
    const ready = align >= ALIGN_THRESHOLD;
    els.next.disabled = !ready;
    els.next.textContent = isLastOfRun() ? 'Finish Run' : 'Next Season';
    els.alignStat.classList.toggle('ad-aligned', ready);
    return ready;
  }

  function renderAudioControls() {
    els.muteBtn.setAttribute('aria-pressed', audio.muted ? 'true' : 'false');
    els.muteBtn.setAttribute('aria-label', audio.muted ? 'Sound off. Press to unmute' : 'Sound on. Press to mute');
    const pct = Math.round(audio.volume * 100);
    els.volume.value = String(pct);
    els.volumeOut.textContent = `${pct}%`;
  }

  function statsLine() {
    const d = stats.data;
    const fastest = d.bestTimeMs > 0 ? formatClock(d.bestTimeMs) : 'none yet';
    return `Best score ${d.bestScore}, furthest season ${d.bestStage}, best exact streak ${d.bestStreak}, fastest full run ${fastest}, runs completed ${d.runs}.`;
  }

  function renderStatsText() {
    els.startStats.textContent = statsLine();
    els.storageNote.hidden = stats.persistent && !stats.recovered;
    els.storageNote.textContent = stats.recovered
      ? 'Saved stats were unreadable and have been reset.'
      : 'Progress cannot be saved in this browser, so stats last for this visit only.';
  }

  // ---- Game rules ------------------------------------------------------------
  function pulseAligned() {
    els.alignStat.classList.add('ad-pulse');
    // Game-time cooldown: it freezes while paused instead of expiring in the background.
    clock.after(FEEDBACK_MS, () => els.alignStat.classList.remove('ad-pulse'));
  }

  function onSliderInput() {
    if (fsm.state !== STATES.PLAYING) return;
    const wasReady = run.aligned;
    const ready = update();
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (ready && !wasReady) {
      audio.chime();
      pulseAligned();
      setStatus(isLastOfRun()
        ? 'Aligned. Press Finish Run to complete the last season.'
        : 'Aligned. Press Next Season to continue.');
    } else if (!ready && wasReady) {
      setStatus('Alignment slipped below 95%. Keep adjusting.');
    } else if (now - lastTickSound >= SLIDER_TICK_GAP_MS) {
      audio.tick();
    }
    if (now - lastTickSound >= SLIDER_TICK_GAP_MS) lastTickSound = now;
    run.aligned = ready;
  }

  function resetSliders() {
    els.lat.value = String(DEFAULT_LAT);
    els.off.value = String(DEFAULT_OFF);
  }

  function beginPuzzle() {
    run.puzzleStartMs = clock.elapsedMs;
    run.aligned = update();
    renderHud();
  }

  function advance() {
    if (fsm.state !== STATES.PLAYING || !update()) return;
    const p = currentPuzzle();
    const exact = Number(els.lat.value) === p.lat && Number(els.off.value) === p.eot;
    if (!run.practice) {
      const bonus = speedBonus(clock.elapsedMs - run.puzzleStartMs);
      run.score += SOLVE_POINTS + bonus;
      run.streak = exact ? run.streak + 1 : 0;
      run.solved += 1;
      if (stats.noteProgress(run.score, run.solved, run.streak)) run.newBest = true;
      setStatus(`Season solved: ${SOLVE_POINTS} points plus ${bonus} speed bonus${exact ? ', exact match' : ''}.`);
      if (run.idx === PUZZLES.length - 1) {
        fsm.send('finish');
        return;
      }
    } else {
      setStatus('Free play: next season loaded.');
    }
    run.idx = (run.idx + 1) % PUZZLES.length;
    beginPuzzle();
  }

  function resetRun(practice) {
    clock.reset();
    els.alignStat.classList.remove('ad-pulse');
    run.idx = 0;
    run.score = 0;
    run.streak = 0;
    run.solved = 0;
    run.practice = practice === true;
    run.newBest = false;
    run.summary = '';
    shownClock = '';
    resetSliders();
    setStatus(practice ? 'Free play: the puzzles loop and nothing is recorded.' : START_STATUS);
    beginPuzzle();
  }

  function finishRun() {
    const runMs = clock.elapsedMs;
    const beaten = stats.noteProgress(run.score, run.solved, run.streak) || run.newBest;
    const fastest = stats.completeRun(runMs);
    run.summary = `All ${PUZZLES.length} seasons aligned in ${formatClock(runMs)}. Final score ${run.score}. `
      + (beaten ? 'New best score. ' : '') + (fastest ? 'New fastest run. ' : '') + statsLine();
    els.overSummary.textContent = run.summary;
    setStatus(`Run complete. Final score ${run.score}.`);
    renderStatsText();
  }

  // ---- Session transitions -------------------------------------------------
  function onTransition(to, from, event) {
    if (event === 'start' || event === 'restart') resetRun(false);
    if (event === 'practice') resetRun(true);
    if (event === 'finish') finishRun();

    if (to === STATES.PLAYING) {
      clock.resume();
      audio.resume();
    } else {
      clock.pause();
      audio.suspend();
    }
    document.body.setAttribute('data-session', to);
    els.pauseBtn.setAttribute('aria-pressed', to === STATES.PAUSED ? 'true' : 'false');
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
    const hits = document.querySelectorAll(`.ad-legend kbd[data-key="${key}"]`);
    Array.prototype.forEach.call(hits, (el) => {
      el.classList.add('ad-kbd-hit');
      life.timeout(() => el.classList.remove('ad-kbd-hit'), KEY_FLASH_MS);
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
    if (dt > 0) renderClock();
  }

  // ---- Wiring ------------------------------------------------------------------
  stats.load();
  setAudio(stats.data.muted, stats.data.volume, false);
  resetSliders();
  setStatus(START_STATUS);
  update();
  renderHud();
  renderStatsText();
  document.body.setAttribute('data-session', fsm.state);

  fsm.onChange(onTransition);

  life.listen(els.lat, 'input', onSliderInput);
  life.listen(els.off, 'input', onSliderInput);
  life.listen(els.next, 'click', advance);
  life.listen(els.helpBtn, 'click', () => fsm.send('help'));
  life.listen(els.closeHelp, 'click', () => fsm.send('close'));
  life.listen(els.pauseBtn, 'click', togglePause);
  life.listen(els.muteBtn, 'click', toggleMute);
  life.listen(els.startBtn, 'click', () => { pauseReason = 'user'; fsm.send('start'); });
  life.listen(els.startHelp, 'click', () => fsm.send('help'));
  life.listen(els.resume, 'click', resumeGame);
  life.listen(els.pauseRestart, 'click', restartGame);
  life.listen(els.pauseHelp, 'click', () => fsm.send('help'));
  life.listen(els.overRestart, 'click', restartGame);
  life.listen(els.overPractice, 'click', () => fsm.send('practice'));
  life.listen(els.overHelp, 'click', () => fsm.send('help'));
  life.listen(els.volume, 'input', () => setAudio(audio.muted, Number(els.volume.value) / 100, true));
  life.listen(document, 'keydown', onKeyDown, true);
  life.listen(document, 'visibilitychange', onVisibility);
  life.listen(window, 'blur', autoPause);
  life.listen(window, 'message', onMessage);
  life.interval(tick, TICK_INTERVAL_MS);
  life.onDispose(() => { els.shell.inert = false; });

  openOverlay(els.startOverlay);
  postParent({ type: 'ARCADEVERSE_REQUEST_AUDIO_CONFIG' });
})();
