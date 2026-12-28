(function (root) {
  'use strict';

  /* ------------------------------------------------------------------
   * Capstan Winch: anchorage data (unchanged)
   * ---------------------------------------------------------------- */
  const PORTS = [
    'Portsmouth', 'Falmouth', 'Bristol', 'Plymouth', 'Lisbon',
    'Cadiz', 'Naples', 'Gibraltar', 'Cork', 'Southampton'
  ];

  const SCORE = { cleanHeave: 10, hotHeave: 2, anchorage: 100 };
  const HOT_HEAT = 80;
  const CLEAR_DELAY_MS = 700;
  const MAX_STEP_MS = 100;
  const STATS_KEY = 'arcadeverse.capstan-winch.stats';
  const STATS_VERSION = 1;

  /* Single source of truth for the controls legend and the key handler. */
  const KEYMAP = [
    { action: 'heave', keys: ['W', 'ArrowUp'], label: 'Heave the capstan', pointer: 'Click Heave Capstan or click the wheel', touch: 'Tap Heave Capstan or tap the wheel' },
    { action: 'pawl', keys: ['E', 'ArrowDown'], label: 'Engage the pawl (cool the brake)', pointer: 'Click Engage Pawl', touch: 'Tap Engage Pawl' },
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
    return { version: STATS_VERSION, bestScore: 0, bestStreak: 0, bestPort: 0, runsCompleted: 0, audio: { muted: false, volume: 0.8 } };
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
    out.bestPort = Math.min(cleanInt(raw.bestPort, 1e5), PORTS.length);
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
        stats.bestPort = Math.max(stats.bestPort, Math.min(cleanInt(run.cleared, 1e5), PORTS.length));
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
    PORTS: PORTS, KEYMAP: KEYMAP, STATES: STATES, STATS_KEY: STATS_KEY, STATS_VERSION: STATS_VERSION,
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
  const canvas = $('capstan-canvas');
  const ctx = canvas.getContext('2d');
  const shell = document.querySelector('.capstan-shell');
  const el = {
    port: $('port-label'), chain: $('chain-label'), brake: $('brake-label'),
    score: $('score-label'), time: $('time-label'), feedback: $('feedback-msg'), live: $('sr-status'),
    pauseBtn: $('pause-btn'), soundBtn: $('sound-btn')
  };
  const overlays = { START: $('overlay-start'), PAUSED: $('overlay-pause'), HELP_MODAL: $('help-modal'), GAME_OVER: $('overlay-over') };
  const motionQuery = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  const reduceMotion = function () { return !!(motionQuery && motionQuery.matches); };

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
  let shownTime = -1;

  function newRun() {
    return { idx: 0, chainOut: 60, heat: 10, angle: 0, spin: 0, glow: 0, score: 0, streak: 0, cleared: 0, locked: false };
  }

  const session = createSession({ onChange: onStateChange });

  function say(text) { el.feedback.textContent = text; }
  function announce(text) { el.live.textContent = ''; el.live.textContent = text; }

  function loadPort(i) {
    sim.idx = (i + PORTS.length) % PORTS.length;
    sim.chainOut = 60 + sim.idx * 5;
    sim.heat = 10;
    sim.spin = 0;
    sim.locked = false;
    render();
  }

  /* ---------------- simulation ---------------- */
  function stepSim(dt) {
    timers.step(dt);
    // The wheel keeps turning after a heave and slows down; it only does so while time runs.
    if (sim.spin > 0.0005) {
      sim.angle += sim.spin * dt;
      sim.spin *= reduceMotion() ? 0 : Math.exp(-dt / 350);
      if (reduceMotion()) sim.spin = 0;
    }
    sim.glow = sim.heat > HOT_HEAT ? sim.glow + dt : 0;
  }

  function pushScore(points) {
    sim.score += points;
    postHub('ARCADEVERSE_GAME_SCORE', { score: sim.score });
    store.recordProgress(sim);
  }

  function canAct() { return session.state === STATES.PLAYING && !sim.locked && !destroyed; }

  function heave() {
    if (!canAct()) return;
    sim.angle += 0.4;
    sim.spin = reduceMotion() ? 0 : 0.0012;
    sim.chainOut = Math.max(0, sim.chainOut - 10);
    sim.heat = Math.min(100, sim.heat + 12);
    const hot = sim.heat > HOT_HEAT;
    if (hot) { sim.streak = 0; audio.play('reject'); } else { sim.streak += 1; audio.play('move'); }
    pushScore(hot ? SCORE.hotHeave : SCORE.cleanHeave);
    if (sim.chainOut === 0) {
      completePort();
      return;
    }
    say(hot ? 'Brake running hot. Engage the pawl to cool it.' : 'Chain hauled aboard.');
    render();
  }

  function pawl() {
    if (!canAct()) return;
    sim.heat = Math.max(0, sim.heat - 25);
    audio.play('feed');
    say('Pawl engaged; brake cooled.');
    render();
  }

  function completePort() {
    sim.cleared += 1;
    sim.locked = true;
    pushScore(SCORE.anchorage);
    audio.play('clear');
    const last = sim.cleared >= PORTS.length;
    say(last ? 'Final anchor aweigh!' : 'Anchor aweigh! Advancing to next anchorage.');
    announce('Anchorage ' + sim.cleared + ' complete. Plus ' + SCORE.anchorage + ' points.');
    render();
    timers.after(CLEAR_DELAY_MS, function () {
      if (last) { session.finish(); } else { loadPort(sim.idx + 1); }
    });
  }

  /* ---------------- rendering ---------------- */
  function fmtTime(ms) {
    const s = Math.floor(ms / 1000);
    return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
  }

  function paintTime(force) {
    const s = Math.floor(session.elapsedMs / 1000);
    if (force || s !== shownTime) {
      shownTime = s;
      el.time.textContent = 'Time: ' + fmtTime(session.elapsedMs);
    }
  }

  function render() {
    el.port.textContent = 'Anchorage ' + (sim.idx + 1) + ' / ' + PORTS.length + ' (' + PORTS[sim.idx] + ')';
    el.chain.textContent = 'Chain Out: ' + sim.chainOut + ' m';
    el.brake.textContent = 'Brake Heat: ' + sim.heat + '%';
    el.score.textContent = 'Score: ' + sim.score;
    paintTime(false);

    ctx.fillStyle = '#0e0a06';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Band-brake heat gauge along the bottom edge; pulses while hot.
    const hot = sim.heat > HOT_HEAT;
    const pulse = hot && !reduceMotion() ? 0.55 + 0.45 * Math.sin(sim.glow / 120) : 1;
    ctx.fillStyle = '#2b2116';
    ctx.fillRect(40, canvas.height - 24, canvas.width - 80, 8);
    ctx.globalAlpha = pulse;
    ctx.fillStyle = hot ? '#f85149' : '#9ece6a';
    ctx.fillRect(40, canvas.height - 24, (canvas.width - 80) * sim.heat / 100, 8);
    ctx.globalAlpha = 1;

    ctx.save();
    ctx.translate(canvas.width * 0.5, canvas.height * 0.5);
    ctx.rotate(sim.angle);
    ctx.strokeStyle = '#d4af37';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(0, 0, 75, 0, Math.PI * 2);
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2);
      ctx.moveTo(0, 0);
      ctx.lineTo(105, 0);
    }
    ctx.stroke();
    ctx.restore();
  }

  function frame(ts) {
    rafId = null;
    if (destroyed || session.state !== STATES.PLAYING) return;
    const dt = session.tick(ts);
    if (dt > 0) stepSim(dt);
    if (session.state !== STATES.PLAYING) return;
    render();
    rafId = root.requestAnimationFrame(frame);
  }

  function startLoop() { if (rafId === null && !destroyed) rafId = root.requestAnimationFrame(frame); }
  function stopLoop() { if (rafId !== null) { root.cancelAnimationFrame(rafId); rafId = null; } }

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

    Object.keys(overlays).forEach(function (k) { overlays[k].classList.toggle('hidden', k !== name); });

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
        sim = newRun();
        timers.clear();
        loadPort(0);
        say(reason === 'restart' ? 'Run restarted. Heave the capstan to weigh anchor.' : 'Click Heave Capstan rhythmically to weigh anchor and engage the pawl to hold chain.');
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
    $('over-score').textContent = String(sim.score);
    $('over-time').textContent = fmtTime(session.elapsedMs);
    $('over-ports').textContent = sim.cleared + ' / ' + PORTS.length;
    $('over-best').textContent = String(store.stats.bestScore);
    $('over-note').textContent = beat ? 'New personal best score.' : 'Your personal best is ' + store.stats.bestScore + '.';
    postHub('ARCADEVERSE_GAME_OVER', { details: { score: sim.score, isHighScore: beat } });
    renderStats();
  }

  function renderStats() {
    const s = store.stats;
    const note = store.memoryOnly ? ' (saving unavailable in this browser)' : '';
    $('stats-line').textContent = 'Best score ' + s.bestScore + ', best streak ' + s.bestStreak + ', best anchorages cleared ' + s.bestPort + ', runs completed ' + s.runsCompleted + note;
  }

  function renderLegend() {
    const body = $('legend-body');
    body.textContent = '';
    KEYMAP.forEach(function (row) {
      const tr = document.createElement('tr');
      [row.label, row.keys.join(' / '), row.pointer, row.touch].forEach(function (text, i) {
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
    el.soundBtn.setAttribute('aria-pressed', audio.muted ? 'true' : 'false');
    $('sound-text').textContent = audio.muted ? 'Sound off' : 'Sound on';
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
  function restartRun() {
    if (session.state === STATES.START) { startRun(); return; }
    if (session.state === STATES.HELP_MODAL) return;
    session.restart();
  }

  function startRun() {
    if (session.state === STATES.START) session.start();
  }

  function runAction(action) {
    switch (action) {
      case 'heave': heave(); break;
      case 'pawl': pawl(); break;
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

  function bindClick(id, fn) { listen($(id), 'click', fn); }

  function bindInput() {
    bindClick('heave-btn', function () { runAction('heave'); });
    bindClick('pawl-btn', function () { runAction('pawl'); });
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

    // Clicking or tapping the wheel heaves the capstan.
    listen(canvas, 'pointerdown', function (e) {
      if (!canAct()) return;
      const rect = canvas.getBoundingClientRect();
      if (!rect.width) return;
      const x = (e.clientX - rect.left) * (canvas.width / rect.width);
      const y = (e.clientY - rect.top) * (canvas.height / rect.height);
      if (Math.hypot(x - canvas.width / 2, y - canvas.height / 2) <= 110) runAction('heave');
    });

    listen(document, 'keydown', function (e) {
      if (destroyed || e.defaultPrevented) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (trapTab(e)) return;
      const action = actionForKey(e.key);
      if (!action) return;
      if (e.repeat) return;
      const state = session.state;
      if (state === STATES.HELP_MODAL && action !== 'pause' && action !== 'help' && action !== 'mute') return;
      if ((state === STATES.START || state === STATES.GAME_OVER) && action !== 'help' && action !== 'mute' && action !== 'restart') return;
      if (state === STATES.PAUSED && action !== 'pause' && action !== 'help' && action !== 'mute' && action !== 'restart') return;
      e.preventDefault();
      runAction(action);
    });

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
  loadPort(0);
  bindInput();
  applyOverlay(STATES.START, STATES.START);
  postHub('ARCADEVERSE_REQUEST_AUDIO_CONFIG', {});
})(typeof window !== 'undefined' ? window : globalThis);
