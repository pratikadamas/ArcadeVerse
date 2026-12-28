(function (root) {
  'use strict';

  /* ------------------------------------------------------------------
   * Canal Sluice: puzzle data (unchanged)
   * ---------------------------------------------------------------- */
  const FLIGHTS = [
    { name: 'Millbrook Step', levels: [6.0, 2.0, 2.0], rafts: 2, reservoir: 100 },
    { name: 'Timber Gorge', levels: [8.0, 4.0, 1.5], rafts: 2, reservoir: 90 },
    { name: 'Cedar Ridge', levels: [9.0, 5.0, 2.0], rafts: 3, reservoir: 85 },
    { name: 'Pine Valley', levels: [7.5, 3.0, 1.0], rafts: 3, reservoir: 80 },
    { name: 'Granite Cut', levels: [10.0, 6.0, 2.5], rafts: 3, reservoir: 75 },
    { name: 'Alder Falls', levels: [8.5, 4.5, 1.5], rafts: 4, reservoir: 75 },
    { name: 'Barge Summit', levels: [11.0, 6.5, 2.0], rafts: 4, reservoir: 70 },
    { name: 'Ironwood Lock', levels: [9.5, 5.0, 1.5], rafts: 4, reservoir: 70 },
    { name: 'Spruce Terrace', levels: [10.5, 5.5, 2.0], rafts: 5, reservoir: 65 },
    { name: 'Cascade Flight', levels: [12.0, 7.0, 2.5], rafts: 5, reservoir: 65 },
    { name: 'Highland Weir', levels: [11.5, 6.0, 1.5], rafts: 5, reservoir: 60 },
    { name: 'Grand Aqueduct', levels: [12.5, 6.5, 2.0], rafts: 6, reservoir: 60 }
  ];

  const SCORE = { move: 10, dispatch: 100, flightBase: 50 };
  const CLEAR_DELAY_MS = 700;
  const MAX_STEP_MS = 100;
  const STATS_KEY = 'arcadeverse.canal-sluice.stats';
  const STATS_VERSION = 1;

  /* Single source of truth for the controls legend and the key handler. */
  const KEYMAP = [
    { action: 'valve12', keys: ['1'], label: 'Equalize chambers 1 and 2', pointer: 'Click the gap between chambers 1 and 2', touch: 'Tap the gap between chambers 1 and 2' },
    { action: 'valve23', keys: ['2'], label: 'Equalize chambers 2 and 3', pointer: 'Click the gap between chambers 2 and 3', touch: 'Tap the gap between chambers 2 and 3' },
    { action: 'feed', keys: ['F'], label: 'Summit Feed into chamber 1', pointer: 'Click Summit Feed', touch: 'Tap Summit Feed' },
    { action: 'advance', keys: ['D'], label: 'Move the raft', pointer: 'Click the chamber holding the raft', touch: 'Tap the chamber holding the raft' },
    { action: 'next', keys: ['N'], label: 'Skip to the next flight', pointer: 'Click Next Flight', touch: 'Tap Next Flight' },
    { action: 'pause', keys: ['P', 'Esc'], label: 'Pause or resume', pointer: 'Click Pause', touch: 'Tap Pause' },
    { action: 'restart', keys: ['R'], label: 'Restart the run', pointer: 'Click Restart', touch: 'Tap Restart' },
    { action: 'mute', keys: ['M'], label: 'Mute or unmute', pointer: 'Click Sound', touch: 'Tap Sound' },
    { action: 'help', keys: ['H'], label: 'Open How to Play', pointer: 'Click How to Play', touch: 'Tap How to Play' }
  ];

  const STATES = Object.freeze({
    START: 'START',
    PLAYING: 'PLAYING',
    PAUSED: 'PAUSED',
    HELP_MODAL: 'HELP_MODAL',
    GAME_OVER: 'GAME_OVER'
  });

  const ALLOWED = {
    START: ['PLAYING', 'HELP_MODAL'],
    PLAYING: ['PAUSED', 'HELP_MODAL', 'GAME_OVER', 'PLAYING'],
    PAUSED: ['PLAYING', 'HELP_MODAL'],
    HELP_MODAL: ['START', 'PLAYING', 'PAUSED', 'GAME_OVER'],
    GAME_OVER: ['PLAYING', 'HELP_MODAL']
  };

  /* ------------------------------------------------------------------
   * Session state machine with a clock that only runs while PLAYING
   * ---------------------------------------------------------------- */
  function createSession(options) {
    const opts = options || {};
    const onChange = typeof opts.onChange === 'function' ? opts.onChange : function () {};
    let state = STATES.START;
    let returnState = STATES.START;
    let lastTs = null;
    let elapsedMs = 0;

    function change(next, reason) {
      const prev = state;
      state = next;
      // Any state change drops the reference timestamp: the next tick after
      // a resume contributes zero time, so nothing jumps forward.
      lastTs = null;
      onChange(next, prev, reason || '');
    }

    function transition(to, reason) {
      if (!ALLOWED[state] || ALLOWED[state].indexOf(to) === -1) return false;
      if (to === STATES.HELP_MODAL) returnState = state;
      change(to, reason);
      return true;
    }

    return {
      STATES: STATES,
      get state() { return state; },
      get returnState() { return returnState; },
      get elapsedMs() { return elapsedMs; },
      canTransition: function (to) { return !!ALLOWED[state] && ALLOWED[state].indexOf(to) !== -1; },
      transition: transition,
      start: function () { elapsedMs = 0; return state === STATES.START ? transition(STATES.PLAYING, 'start') : false; },
      restart: function () {
        if (state === STATES.HELP_MODAL) return false;
        elapsedMs = 0;
        return transition(STATES.PLAYING, 'restart');
      },
      pause: function (reason) { return state === STATES.PLAYING ? transition(STATES.PAUSED, reason || 'pause') : false; },
      resume: function (reason) { return state === STATES.PAUSED ? transition(STATES.PLAYING, reason || 'resume') : false; },
      togglePause: function () {
        if (state === STATES.PLAYING) return transition(STATES.PAUSED, 'toggle');
        if (state === STATES.PAUSED) return transition(STATES.PLAYING, 'toggle');
        return false;
      },
      openHelp: function () { return state !== STATES.HELP_MODAL ? transition(STATES.HELP_MODAL, 'help') : false; },
      closeHelp: function () { return state === STATES.HELP_MODAL ? transition(returnState, 'help-close') : false; },
      finish: function () { return state === STATES.PLAYING ? transition(STATES.GAME_OVER, 'finish') : false; },
      /* Advance the session clock. Returns the milliseconds simulated. */
      tick: function (ts) {
        if (state !== STATES.PLAYING) { lastTs = null; return 0; }
        if (lastTs === null) { lastTs = ts; return 0; }
        const dt = Math.max(0, Math.min(ts - lastTs, MAX_STEP_MS));
        lastTs = ts;
        elapsedMs += dt;
        return dt;
      }
    };
  }

  /* Simulation-time timers: they only advance when step(dt) is called. */
  function createTimers() {
    let queue = [];
    return {
      get size() { return queue.length; },
      after: function (ms, fn) { queue.push({ left: Math.max(0, ms), fn: fn }); },
      step: function (dt) {
        if (!queue.length) return;
        const due = [];
        queue = queue.filter(function (t) {
          t.left -= dt;
          if (t.left <= 0) { due.push(t); return false; }
          return true;
        });
        due.forEach(function (t) { t.fn(); });
      },
      clear: function () { queue = []; }
    };
  }

  /* ------------------------------------------------------------------
   * Versioned personal stats with schema validation and safe storage
   * ---------------------------------------------------------------- */
  function defaultStats() {
    return { version: STATS_VERSION, bestScore: 0, bestStreak: 0, bestFlight: 0, runsCompleted: 0, audio: { muted: false, volume: 0.8 } };
  }

  function cleanInt(value, max) {
    const n = Number(value);
    if (typeof value === 'boolean' || value === null || !isFinite(n) || n < 0) return 0;
    return Math.min(Math.floor(n), max);
  }

  function sanitizeStats(raw) {
    const out = defaultStats();
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { stats: out, recovered: true };
    out.bestScore = cleanInt(raw.bestScore, 1e7);
    out.bestStreak = cleanInt(raw.bestStreak, 1e5);
    out.bestFlight = Math.min(cleanInt(raw.bestFlight, 1e5), FLIGHTS.length);
    out.runsCompleted = cleanInt(raw.runsCompleted, 1e6);
    if (raw.audio && typeof raw.audio === 'object') {
      if (typeof raw.audio.muted === 'boolean') out.audio.muted = raw.audio.muted;
      const v = Number(raw.audio.volume);
      if (typeof raw.audio.volume === 'number' && isFinite(v)) out.audio.volume = Math.max(0, Math.min(1, v));
    }
    return { stats: out, recovered: raw.version !== STATS_VERSION };
  }

  function createStatsStore(getStorage) {
    let stats = defaultStats();
    let memoryOnly = false;
    let recovered = false;

    function storage() {
      try { return typeof getStorage === 'function' ? getStorage() : null; } catch (_) { return null; }
    }

    function load() {
      const store = storage();
      if (!store) { memoryOnly = true; stats = defaultStats(); return stats; }
      let text = null;
      try { text = store.getItem(STATS_KEY); } catch (_) { memoryOnly = true; }
      if (text === null || text === undefined) { stats = defaultStats(); return stats; }
      try {
        const result = sanitizeStats(JSON.parse(text));
        stats = result.stats;
        recovered = result.recovered;
      } catch (_) {
        stats = defaultStats();
        recovered = true;
      }
      return stats;
    }

    function save() {
      const store = storage();
      if (!store) { memoryOnly = true; return false; }
      try {
        store.setItem(STATS_KEY, JSON.stringify(stats));
        return true;
      } catch (_) {
        memoryOnly = true;
        return false;
      }
    }

    return {
      load: load,
      save: save,
      get stats() { return stats; },
      get memoryOnly() { return memoryOnly; },
      get recovered() { return recovered; },
      /* Raise personal bests; returns true when the best score improved. */
      recordProgress: function (run) {
        const beat = run.score > stats.bestScore;
        stats.bestScore = Math.max(stats.bestScore, cleanInt(run.score, 1e7));
        stats.bestStreak = Math.max(stats.bestStreak, cleanInt(run.streak, 1e5));
        stats.bestFlight = Math.max(stats.bestFlight, Math.min(cleanInt(run.cleared, 1e5), FLIGHTS.length));
        save();
        return beat;
      },
      recordCompletion: function () { stats.runsCompleted = Math.min(stats.runsCompleted + 1, 1e6); save(); },
      setAudio: function (muted, volume) {
        stats.audio.muted = !!muted;
        stats.audio.volume = Math.max(0, Math.min(1, Number(volume) || 0));
        save();
      }
    };
  }

  /* ------------------------------------------------------------------
   * Audio bus: one AudioContext, suspended while the session is frozen
   * ---------------------------------------------------------------- */
  function createAudioBus(AudioCtor) {
    let ctx = null;
    let master = null;
    let muted = false;
    let volume = 0.8;
    let closed = false;

    function gainValue() { return muted ? 0 : volume; }

    function ensure() {
      if (ctx || closed || !AudioCtor || muted) return ctx;
      try {
        ctx = new AudioCtor();
        master = ctx.createGain();
        master.gain.value = gainValue();
        master.connect(ctx.destination);
      } catch (_) { ctx = null; master = null; }
      return ctx;
    }

    function apply() {
      if (master) {
        try { master.gain.value = gainValue(); } catch (_) {}
      }
    }

    function tone(freq, dur, type, vol, at, slideTo) {
      const c = ensure();
      if (!c || !master) return;
      try {
        const t0 = c.currentTime + (at || 0);
        const osc = c.createOscillator();
        const env = c.createGain();
        osc.type = type || 'sine';
        osc.frequency.setValueAtTime(freq, t0);
        if (slideTo) osc.frequency.linearRampToValueAtTime(slideTo, t0 + dur);
        env.gain.setValueAtTime(0.0001, t0);
        env.gain.linearRampToValueAtTime(vol || 0.15, t0 + 0.012);
        env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        osc.connect(env);
        env.connect(master);
        osc.start(t0);
        osc.stop(t0 + dur + 0.03);
      } catch (_) {}
    }

    const SFX = {
      valve: function () { tone(210, 0.2, 'sine', 0.18, 0, 330); },
      feed: function () { tone(140, 0.26, 'triangle', 0.18, 0, 210); },
      move: function () { tone(440, 0.1, 'square', 0.07); tone(560, 0.1, 'square', 0.07, 0.09); },
      reject: function () { tone(120, 0.22, 'sawtooth', 0.09, 0, 90); },
      clear: function () { tone(523, 0.14, 'triangle', 0.16); tone(659, 0.14, 'triangle', 0.16, 0.13); tone(784, 0.26, 'triangle', 0.16, 0.26); },
      over: function () { tone(392, 0.2, 'triangle', 0.16); tone(523, 0.2, 'triangle', 0.16, 0.18); tone(659, 0.2, 'triangle', 0.16, 0.36); tone(784, 0.5, 'triangle', 0.18, 0.54); },
      ui: function () { tone(660, 0.05, 'sine', 0.08); }
    };

    return {
      get muted() { return muted; },
      get volume() { return volume; },
      get gain() { return gainValue(); },
      get state() { return ctx ? ctx.state : 'none'; },
      play: function (name) { if (!muted && SFX[name]) SFX[name](); },
      configure: function (cfg) {
        if (typeof cfg.muted === 'boolean') muted = cfg.muted;
        if (typeof cfg.volume === 'number' && isFinite(cfg.volume)) volume = Math.max(0, Math.min(1, cfg.volume));
        apply();
      },
      suspend: function () { if (ctx && ctx.state === 'running') { try { const p = ctx.suspend(); if (p && p.catch) p.catch(function () {}); } catch (_) {} } },
      resume: function () { if (ctx && ctx.state === 'suspended') { try { const p = ctx.resume(); if (p && p.catch) p.catch(function () {}); } catch (_) {} } },
      close: function () {
        closed = true;
        if (ctx) { try { const p = ctx.close(); if (p && p.catch) p.catch(function () {}); } catch (_) {} }
        ctx = null;
        master = null;
      }
    };
  }

  /* ------------------------------------------------------------------
   * Hub bridge: map ArcadeVerse postMessage payloads to game callbacks
   * ---------------------------------------------------------------- */
  function handleHubMessage(data, handlers) {
    if (!data || typeof data !== 'object' || typeof data.type !== 'string') return false;
    switch (data.type) {
      case 'AV_INIT_SESSION':
        if (typeof data.sessionToken === 'string') handlers.onSession(data.sessionToken);
        return true;
      case 'ARCADEVERSE_PAUSE':
      case 'ARCADEVERSE_ESC_PAUSE':
        handlers.onPause();
        return true;
      case 'ARCADEVERSE_RESUME':
        handlers.onResume();
        return true;
      case 'ARCADEVERSE_TEARDOWN':
        handlers.onTeardown();
        return true;
      case 'ARCADEVERSE_AUDIO_CONFIG':
      case 'ARCADEVERSE_VOLUME_SYNC':
        handlers.onAudio({ muted: data.muted, volume: data.volume });
        return true;
      case 'AV_MUTE_CHANGE':
        if (data.payload && typeof data.payload === 'object') handlers.onAudio({ muted: data.payload.muted, volume: data.payload.volume });
        return true;
      case 'ARCADEVERSE_SET_VOLUME':
        handlers.onAudio({ volume: data.volume });
        return true;
      default:
        return false;
    }
  }

  /* Key to action lookup, derived from KEYMAP so the legend never drifts. */
  function actionForKey(key) {
    const k = String(key || '');
    const norm = k === 'Escape' ? 'Esc' : (k.length === 1 ? k.toUpperCase() : k);
    for (let i = 0; i < KEYMAP.length; i++) {
      if (KEYMAP[i].keys.indexOf(norm) !== -1) return KEYMAP[i].action;
    }
    return null;
  }

  const api = {
    FLIGHTS: FLIGHTS, KEYMAP: KEYMAP, STATES: STATES, STATS_KEY: STATS_KEY, STATS_VERSION: STATS_VERSION,
    createSession: createSession, createTimers: createTimers, createStatsStore: createStatsStore,
    createAudioBus: createAudioBus, sanitizeStats: sanitizeStats, defaultStats: defaultStats,
    handleHubMessage: handleHubMessage, actionForKey: actionForKey
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof document === 'undefined') return;

  /* ------------------------------------------------------------------
   * Browser game
   * ---------------------------------------------------------------- */
  const $ = function (id) { return document.getElementById(id); };
  const canvas = $('sluice-canvas');
  const ctx = canvas.getContext('2d');
  const shell = document.querySelector('.sluice-shell');
  const el = {
    flight: $('flight-label'), reservoir: $('reservoir-label'), raft: $('raft-label'),
    score: $('score-label'), time: $('time-label'), feedback: $('feedback-msg'), status: $('sr-status'),
    pauseBtn: $('pause-btn'), soundBtn: $('sound-btn'), helpBtn: $('help-btn')
  };
  const overlays = { START: $('overlay-start'), PAUSED: $('overlay-pause'), HELP_MODAL: $('help-modal'), GAME_OVER: $('overlay-over') };
  const motionQuery = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  const reduceMotion = function () { return !!(motionQuery && motionQuery.matches); };

  const CH = { w: 180, gap: 40, startX: 70, baseY: 330, top: 60, scaleY: 20 };
  const chamberX = function (i) { return CH.startX + i * (CH.w + CH.gap); };

  const listeners = [];
  function listen(target, type, fn, opts) {
    target.addEventListener(type, fn, opts);
    listeners.push([target, type, fn, opts]);
  }

  const store = createStatsStore(function () { return root.localStorage; });
  store.load();
  const audio = createAudioBus(root.AudioContext || root.webkitAudioContext);
  audio.configure(store.stats.audio);
  const timers = createTimers();

  let rafId = null;
  let destroyed = false;
  let sessionToken = null;
  let returnFocus = null;
  const focusMemory = {};
  let sim = null;
  let fx = [];
  let shownTime = -1;

  function newRun() {
    return { flight: 0, levels: [6, 2, 2], shown: [6, 2, 2], reservoir: 100, raftPos: 0, raftX: chamberX(0), dispatched: 0,
      score: 0, streak: 0, cleared: 0, locked: false, flash: 0 };
  }

  const session = createSession({ onChange: onStateChange });

  function loadFlight(idx) {
    const f = FLIGHTS[(idx + FLIGHTS.length) % FLIGHTS.length];
    sim.flight = (idx + FLIGHTS.length) % FLIGHTS.length;
    sim.levels = f.levels.slice();
    sim.shown = f.levels.slice();
    sim.reservoir = f.reservoir;
    sim.raftPos = 0;
    sim.raftX = chamberX(0);
    sim.dispatched = 0;
    sim.locked = false;
    fx = [];
    render();
  }

    function say(text) { el.feedback.textContent = text; }
  function announce(text) { el.status.textContent = ''; el.status.textContent = text; }

  /* ---------------- simulation ---------------- */
  function ripple(x, y) {
    if (reduceMotion()) return;
    if (fx.length > 24) fx.shift();
    fx.push({ x: x, y: y, age: 0 });
  }

  function stepSim(dt) {
    timers.step(dt);
    const k = reduceMotion() ? 1 : 1 - Math.exp(-dt / 140);
    for (let i = 0; i < 3; i++) {
      const d = sim.levels[i] - sim.shown[i];
      sim.shown[i] = Math.abs(d) < 0.004 ? sim.levels[i] : sim.shown[i] + d * k;
    }
    const tx = chamberX(sim.raftPos);
    sim.raftX = Math.abs(tx - sim.raftX) < 0.5 ? tx : sim.raftX + (tx - sim.raftX) * k;
    for (let j = fx.length - 1; j >= 0; j--) {
      fx[j].age += dt;
      if (fx[j].age > 600) fx.splice(j, 1);
    }
    if (sim.flash > 0) sim.flash = Math.max(0, sim.flash - dt);
  }

  function pushScore(points) {
    sim.score += points;
    postHub('ARCADEVERSE_GAME_SCORE', { score: sim.score });
    store.recordProgress(sim);
  }

  function canAct() { return session.state === STATES.PLAYING && !sim.locked && !destroyed; }

  function actEqualize(a, b) {
    if (!canAct()) return;
    const avg = (sim.levels[a] + sim.levels[b]) * 0.5;
    sim.levels[a] = avg;
    sim.levels[b] = avg;
    ripple(chamberX(a) + CH.w + CH.gap / 2, CH.baseY - avg * CH.scaleY);
    audio.play('valve');
    say('Equalized Chambers ' + (a + 1) + ' & ' + (b + 1) + ' to ' + avg.toFixed(2) + ' m (volume conserved).');
    render();
  }

  function actFeed() {
    if (!canAct()) return;
    if (sim.reservoir >= 10) {
      sim.reservoir -= 10;
      sim.levels[0] = Math.min(12.5, sim.levels[0] + 2.5);
      ripple(chamberX(0) + CH.w / 2, CH.baseY - sim.levels[0] * CH.scaleY);
      audio.play('feed');
      say('Summit feed added 2.5 m to Chamber 1.');
    } else {
      audio.play('reject');
      say('Summit reservoir depleted!');
    }
    render();
  }

  function actAdvance() {
    if (!canAct()) return;
    const f = FLIGHTS[sim.flight];
    if (sim.raftPos === 0 && Math.abs(sim.levels[0] - sim.levels[1]) <= 0.3) {
      sim.raftPos = 1;
      sim.streak += 1;
      audio.play('move');
      say('Raft moved to Chamber 2.');
      pushScore(SCORE.move);
    } else if (sim.raftPos === 1 && Math.abs(sim.levels[1] - sim.levels[2]) <= 0.3) {
      sim.raftPos = 2;
      sim.dispatched += 1;
      sim.streak += 1;
      pushScore(SCORE.dispatch);
      if (sim.dispatched >= f.rafts) {
        completeFlight();
        return;
      }
      audio.play('move');
      say('Raft dispatched! (' + sim.dispatched + '/' + f.rafts + ')');
      sim.raftPos = 0;
      sim.raftX = chamberX(0);
    } else {
      sim.streak = 0;
      sim.flash = 400;
      audio.play('reject');
      say('Equalize adjacent chambers within 0.3 m before moving the raft.');
    }
    render();
  }

  function completeFlight() {
    const bonus = SCORE.flightBase + Math.round(sim.reservoir);
    sim.cleared += 1;
    sim.locked = true;
    pushScore(bonus);
    audio.play('clear');
    const last = sim.cleared >= FLIGHTS.length;
    say(last ? 'Final flight complete!' : 'Flight complete! Advancing to next lock flight.');
    announce('Flight ' + sim.cleared + ' complete. Bonus ' + bonus + ' points.');
    render();
    timers.after(CLEAR_DELAY_MS, function () {
      if (last) { session.finish(); } else { loadFlight(sim.flight + 1); }
    });
  }

  function actNext() {
    if (!canAct()) return;
    loadFlight(sim.flight + 1);
    audio.play('ui');
  }

  /* ---------------- rendering ---------------- */
  function fmtTime(ms) {
    const s = Math.floor(ms / 1000);
    return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
  }

  function render() {
    const f = FLIGHTS[sim.flight];
    el.flight.textContent = 'Flight ' + (sim.flight + 1) + ' / ' + FLIGHTS.length + ' (' + f.name + ')';
    el.reservoir.textContent = 'Summit Reservoir: ' + sim.reservoir.toFixed(0) + '%';
    el.raft.textContent = 'Rafts Dispatched: ' + sim.dispatched + ' / ' + f.rafts;
    el.score.textContent = 'Score: ' + sim.score;
    paintTime(false);

    ctx.fillStyle = '#070e16';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    for (let i = 0; i < 3; i++) {
      const x = chamberX(i);
      const h = sim.shown[i] * CH.scaleY;
      ctx.strokeStyle = sim.flash > 0 ? '#f85149' : '#304863';
      ctx.lineWidth = 3;
      ctx.strokeRect(x, CH.top, CH.w, CH.baseY - CH.top);
      ctx.fillStyle = 'rgba(56, 139, 253, 0.55)';
      ctx.fillRect(x + 2, CH.baseY - h, CH.w - 4, h);
      ctx.fillStyle = '#e6edf3';
      ctx.font = '13px system-ui, sans-serif';
      ctx.fillText('Chamber ' + (i + 1) + ': ' + sim.levels[i].toFixed(1) + 'm', x + 16, 48);
    }
    const rx = sim.raftX + 40;
    const lvl = sim.shown[Math.min(2, Math.max(0, Math.round((sim.raftX - CH.startX) / (CH.w + CH.gap))))];
    ctx.fillStyle = '#d29922';
    ctx.fillRect(rx, CH.baseY - lvl * CH.scaleY - 14, 100, 14);

    for (let j = 0; j < fx.length; j++) {
      const r = fx[j];
      const t = r.age / 600;
      ctx.strokeStyle = 'rgba(126, 231, 135, ' + (1 - t).toFixed(2) + ')';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(r.x, r.y, 6 + t * 26, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function paintTime(force) {
    const s = Math.floor(session.elapsedMs / 1000);
    if (force || s !== shownTime) {
      shownTime = s;
      el.time.textContent = 'Time: ' + fmtTime(session.elapsedMs);
    }
  }

  function frame(ts) {
    rafId = null;
    if (destroyed || session.state !== STATES.PLAYING) return;
    const dt = session.tick(ts);
    if (dt > 0) stepSim(dt);
    if (session.state !== STATES.PLAYING) return;
    paintTime(false);
    render();
    rafId = root.requestAnimationFrame(frame);
  }

  function startLoop() {
    if (rafId === null && !destroyed) rafId = root.requestAnimationFrame(frame);
  }

  function stopLoop() {
    if (rafId !== null) { root.cancelAnimationFrame(rafId); rafId = null; }
  }

  /* ---------------- overlays, focus trap, focus restore ---------------- */
  function focusables(container) {
    return Array.prototype.filter.call(
      container.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'),
      function (n) { return !n.disabled && n.offsetParent !== null; }
    );
  }

  function applyOverlay(state, prev) {
    const name = state === STATES.PLAYING ? null : state;
    const prevName = prev === STATES.PLAYING ? null : prev;
    const anyOpenBefore = Object.keys(overlays).some(function (k) { return !overlays[k].classList.contains('hidden'); });

    if (name === STATES.HELP_MODAL && prevName) focusMemory[prevName] = document.activeElement;
    if (name && !anyOpenBefore) returnFocus = document.activeElement;

    Object.keys(overlays).forEach(function (k) {
      const open = k === name;
      overlays[k].classList.toggle('hidden', !open);
    });

    if (shell) {
      if (name) shell.setAttribute('inert', ''); else shell.removeAttribute('inert');
      shell.setAttribute('aria-hidden', name ? 'true' : 'false');
    }

    if (name) {
      const mem = focusMemory[name];
      const target = (mem && overlays[name].contains(mem) && mem.offsetParent !== null) ? mem : overlays[name].querySelector('[data-autofocus]');
      focusMemory[name] = null;
      if (target) target.focus();
    } else {
      const usable = returnFocus && returnFocus !== document.body && document.contains(returnFocus) && !returnFocus.disabled;
      const back = usable ? returnFocus : el.pauseBtn;
      if (back && back.focus) back.focus();
    }
  }

  function trapTab(e) {
    if (e.key !== 'Tab') return false;
    const open = Object.keys(overlays).map(function (k) { return overlays[k]; }).filter(function (o) { return !o.classList.contains('hidden'); })[0];
    if (!open) return false;
    const items = focusables(open);
    if (!items.length) { e.preventDefault(); return true; }
    const first = items[0];
    const last = items[items.length - 1];
    if (!open.contains(document.activeElement)) { e.preventDefault(); first.focus(); return true; }
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); return true; }
    if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); return true; }
    return false;
  }

  /* ---------------- state change reactions ---------------- */
  function onStateChange(state, prev, reason) {
    if (!sim) return;
    if (state === STATES.PLAYING) {
      if (reason === 'restart' || reason === 'start') {
        if (reason === 'restart') { sim = newRun(); timers.clear(); loadFlight(0); say('Run restarted. Equalize adjacent lock chambers to begin.'); }
        postHub('ARCADEVERSE_GAME_SCORE', { score: 0 });
      }
      audio.resume();
      startLoop();
      if (prev === STATES.PAUSED && reason !== 'hub') postHub('ARCADEVERSE_GAME_RESUMED', {});
    } else {
      stopLoop();
      audio.suspend();
      if (state === STATES.PAUSED && reason !== 'hub') postHub('ARCADEVERSE_GAME_PAUSED', {});
    }
    if (state === STATES.GAME_OVER) onGameOver();
    applyOverlay(state, prev);
    render();
    el.pauseBtn.setAttribute('aria-pressed', state === STATES.PAUSED ? 'true' : 'false');
    const names = { START: 'Ready', PLAYING: 'Running', PAUSED: 'Paused', HELP_MODAL: 'How to play open', GAME_OVER: 'Run complete' };
    announce(names[state] || '');
  }

  function onGameOver() {
    const beat = store.recordProgress(sim);
    store.recordCompletion();
    audio.play('over');
    $('over-title').textContent = 'Canal Complete';
    $('over-score').textContent = String(sim.score);
    $('over-time').textContent = fmtTime(session.elapsedMs);
    $('over-flights').textContent = sim.cleared + ' / ' + FLIGHTS.length;
    $('over-best').textContent = String(store.stats.bestScore);
    $('over-note').textContent = beat ? 'New personal best score.' : 'Your personal best is ' + store.stats.bestScore + '.';
    postHub('ARCADEVERSE_GAME_OVER', { details: { score: sim.score, isHighScore: beat } });
    renderStats();
  }

  function renderStats() {
    const s = store.stats;
    const note = store.memoryOnly ? ' (saving unavailable in this browser)' : '';
    $('stats-line').textContent = 'Best score ' + s.bestScore + ', best streak ' + s.bestStreak + ', best flights cleared ' + s.bestFlight + ', runs completed ' + s.runsCompleted + note;
  }

  function renderLegend() {
    const body = $('legend-body');
    body.textContent = '';
    KEYMAP.forEach(function (row) {
      const tr = document.createElement('tr');
      const cells = [row.label, row.keys.join(' / '), row.pointer, row.touch];
      cells.forEach(function (text, i) {
        const td = document.createElement(i === 0 ? 'th' : 'td');
        if (i === 0) td.scope = 'row';
        if (i === 1) { const kbd = document.createElement('kbd'); kbd.textContent = text; td.appendChild(kbd); } else { td.textContent = text; }
        td.setAttribute('data-label', ['Action', 'Keyboard', 'Pointer', 'Touch'][i]);
        tr.appendChild(td);
      });
      body.appendChild(tr);
    });
  }

  /* ---------------- audio preference ---------------- */
  function paintSound() {
    const muted = audio.muted;
    el.soundBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
    $('sound-text').textContent = muted ? 'Sound off' : 'Sound on';
  }

  function toggleMute() {
    audio.configure({ muted: !audio.muted });
    store.setAudio(audio.muted, audio.volume);
    paintSound();
    if (!audio.muted) audio.play('ui');
    announce(audio.muted ? 'Sound off' : 'Sound on');
  }

  function applyHubAudio(cfg) {
    const next = {};
    if (typeof cfg.muted === 'boolean') next.muted = cfg.muted;
    if (typeof cfg.volume === 'number') next.volume = cfg.volume;
    audio.configure(next);
    store.setAudio(audio.muted, audio.volume);
    paintSound();
  }

  /* ---------------- hub messaging ---------------- */
  function hubTarget() {
    const o = root.location && root.location.origin;
    return o && o !== 'null' ? o : '*';
  }

  function postHub(type, payload) {
    try {
      if (!root.parent || root.parent === root) return;
      const msg = { type: type };
      if (sessionToken) msg.sessionToken = sessionToken;
      Object.keys(payload || {}).forEach(function (k) { msg[k] = payload[k]; });
      root.parent.postMessage(msg, hubTarget());
    } catch (_) {}
  }

  function teardown() {
    if (destroyed) return;
    destroyed = true;
    stopLoop();
    timers.clear();
    fx = [];
    audio.close();
    listeners.forEach(function (l) { l[0].removeEventListener(l[1], l[2], l[3]); });
    listeners.length = 0;
    store.save();
  }

  const hubHandlers = {
    onSession: function (token) { sessionToken = token; postHub('AV_SESSION_ACK', { status: 'connected' }); },
    onPause: function () { session.pause('hub'); },
    onResume: function () { session.resume('hub'); },
    onTeardown: teardown,
    onAudio: applyHubAudio
  };

  /* ---------------- input ---------------- */
  function runAction(action) {
    switch (action) {
      case 'valve12': actEqualize(0, 1); break;
      case 'valve23': actEqualize(1, 2); break;
      case 'feed': actFeed(); break;
      case 'advance': actAdvance(); break;
      case 'next': actNext(); break;
      case 'pause':
        if (session.state === STATES.HELP_MODAL) session.closeHelp(); else session.togglePause();
        break;
      case 'restart': restartRun(); break;
      case 'mute': toggleMute(); break;
      case 'help':
        if (session.state === STATES.HELP_MODAL) session.closeHelp(); else session.openHelp();
        break;
      default: break;
    }
  }

  function restartRun() {
    if (session.state === STATES.START) { startRun(); return; }
    if (session.state === STATES.HELP_MODAL) return;
    session.restart();
  }

  function startRun() {
    if (session.state === STATES.START) {
      sim = newRun();
      timers.clear();
      loadFlight(0);
      session.start();
    }
  }

  function bindClick(id, fn) { listen($(id), 'click', fn); }

  function bindInput() {
    bindClick('valve-1-btn', function () { runAction('valve12'); });
    bindClick('valve-2-btn', function () { runAction('valve23'); });
    bindClick('fill-btn', function () { runAction('feed'); });
    bindClick('advance-btn', function () { runAction('advance'); });
    bindClick('next-btn', function () { runAction('next'); });
    bindClick('restart-btn', function () { runAction('restart'); });
    bindClick('pause-btn', function () { runAction('pause'); });
    bindClick('sound-btn', function () { runAction('mute'); });
    bindClick('help-btn', function () { session.openHelp(); });
    bindClick('start-btn', function () { startRun(); });
    bindClick('start-help-btn', function () { session.openHelp(); });
    bindClick('resume-btn', function () { session.resume('button'); });
    bindClick('pause-restart-btn', function () { session.restart(); });
    bindClick('pause-help-btn', function () { session.openHelp(); });
    bindClick('close-help', function () { session.closeHelp(); });
    bindClick('again-btn', function () { session.restart(); });
    bindClick('over-help-btn', function () { session.openHelp(); });

    listen(canvas, 'pointerdown', function (e) {
      if (!canAct()) return;
      const rect = canvas.getBoundingClientRect();
      if (!rect.width) return;
      const x = (e.clientX - rect.left) * (canvas.width / rect.width);
      const g1 = chamberX(0) + CH.w + CH.gap / 2;
      const g2 = chamberX(1) + CH.w + CH.gap / 2;
      if (Math.abs(x - g1) <= 30) { runAction('valve12'); return; }
      if (Math.abs(x - g2) <= 30) { runAction('valve23'); return; }
      const chamber = Math.floor((x - CH.startX + CH.gap / 2) / (CH.w + CH.gap));
      if (chamber === sim.raftPos) runAction('advance');
    });

    listen(document, 'keydown', function (e) {
      if (destroyed || e.defaultPrevented) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (trapTab(e)) return;
      const action = actionForKey(e.key);
      if (!action) return;
      if (e.repeat && action !== 'valve12' && action !== 'valve23') return;
      const state = session.state;
      if (state === STATES.HELP_MODAL && action !== 'pause' && action !== 'help' && action !== 'mute') return;
      if ((state === STATES.START || state === STATES.GAME_OVER) && action !== 'help' && action !== 'mute' && action !== 'restart') return;
      if (state === STATES.PAUSED && action !== 'pause' && action !== 'help' && action !== 'mute' && action !== 'restart') return;
      e.preventDefault();
      runAction(action);
    });

    // Auto pause when the tab is hidden or the frame loses focus.
    listen(document, 'visibilitychange', function () { if (document.hidden) session.pause('visibility'); });
    listen(root, 'blur', function () { session.pause('blur'); });

    listen(root, 'message', function (e) {
      if (e.source !== root.parent && e.source !== root) return;
      handleHubMessage(e.data, hubHandlers);
    });
    listen(root, 'pagehide', teardown);
  }

  /* ---------------- boot ---------------- */
  renderLegend();
  renderStats();
  paintSound();
  sim = newRun();
  loadFlight(0);
  bindInput();
  applyOverlay(STATES.START, STATES.START);
  postHub('ARCADEVERSE_REQUEST_AUDIO_CONFIG', {});
})(typeof window !== 'undefined' ? window : globalThis);
