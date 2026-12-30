/**
 * Chronometer Cage - marine chronometer calibration bench.
 * Session layer: state machine, fixed-step clock, pause freeze, focus-trapped
 * overlays, hub audio bridge, versioned personal stats and lifecycle teardown.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ChronometerCage = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var VOYAGES = [];
  for (var v = 0; v < 12; v++) VOYAGES.push({ temp: 4 + v * 3.5 });

  var TRIM_DEFAULT = 0;
  var FUSEE_DEFAULT = 75;
  var DRIFT_LIMIT = 0.8;
  var OSC_STEP = 0.08; // radians per 60 Hz step, same swing speed as before

  var STATE = {
    START: 'START',
    PLAYING: 'PLAYING',
    PAUSED: 'PAUSED',
    HELP: 'HELP_MODAL',
    OVER: 'GAME_OVER'
  };

  var ALLOWED = {};
  ALLOWED[STATE.START] = [STATE.PLAYING, STATE.HELP];
  ALLOWED[STATE.PLAYING] = [STATE.PAUSED, STATE.HELP, STATE.OVER];
  ALLOWED[STATE.PAUSED] = [STATE.PLAYING, STATE.HELP];
  ALLOWED[STATE.HELP] = [STATE.START, STATE.PLAYING, STATE.PAUSED, STATE.OVER];
  ALLOWED[STATE.OVER] = [STATE.PLAYING, STATE.HELP];

  var STEP_MS = 1000 / 60;
  var MAX_FRAME_MS = 100;
  var MAX_STEPS_PER_TICK = 6;
  var STATS_KEY = 'chronometer-cage-stats-v1';
  var STATS_VERSION = 1;
  var FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

  function noop() {}

  function calcDrift(voyage, trim, fusee) {
    var thermalErr = (voyage.temp - 20) * 0.22 + trim * 0.14;
    var torqueErr = (fusee - 78) * 0.05;
    return thermalErr + torqueErr;
  }

  /** Points for a certified voyage: tighter drift scores higher (40 to 100). */
  function scoreForDrift(absDrift) {
    var p = Math.round(100 - (absDrift / DRIFT_LIMIT) * 60);
    return Math.min(100, Math.max(40, p));
  }

  // ---------------------------------------------------------------------
  // Session finite-state machine
  // ---------------------------------------------------------------------
  function SessionFSM(initial) {
    this.state = initial || STATE.START;
    this.returnTo = null;
    this.listeners = [];
  }

  SessionFSM.prototype.can = function (to) {
    if (to === this.state) return false;
    if (this.state === STATE.HELP && to !== STATE.PLAYING && to !== this.returnTo) return false;
    return ALLOWED[this.state].indexOf(to) !== -1;
  };

  SessionFSM.prototype.on = function (fn) {
    this.listeners.push(fn);
  };

  SessionFSM.prototype.go = function (to, reason) {
    if (!this.can(to)) return false;
    var from = this.state;
    this.state = to;
    this.returnTo = to === STATE.HELP ? from : null;
    for (var i = 0; i < this.listeners.length; i++) {
      this.listeners[i](to, from, reason || '');
    }
    return true;
  };

  SessionFSM.prototype.togglePause = function () {
    if (this.state === STATE.PLAYING) return this.go(STATE.PAUSED, 'toggle');
    if (this.state === STATE.PAUSED) return this.go(STATE.PLAYING, 'toggle');
    return false;
  };

  SessionFSM.prototype.toggleHelp = function () {
    if (this.state === STATE.HELP) return this.go(this.returnTo, 'help-close');
    return this.go(STATE.HELP, 'help-open');
  };

  /** True while a live session is held still by pause or by help opened over it. */
  SessionFSM.prototype.isFrozenPlay = function () {
    if (this.state === STATE.PAUSED) return true;
    return this.state === STATE.HELP && (this.returnTo === STATE.PLAYING || this.returnTo === STATE.PAUSED);
  };

  /** Overlays stacked bottom to top for a session state. */
  function overlayChain(state, returnTo) {
    function base(s) {
      if (s === STATE.START) return ['help'];
      if (s === STATE.PAUSED) return ['pause'];
      if (s === STATE.OVER) return ['over'];
      return [];
    }
    if (state === STATE.HELP) {
      var below = base(returnTo);
      return returnTo === STATE.START ? below : below.concat(['help']);
    }
    return base(state);
  }

  // ---------------------------------------------------------------------
  // Fixed-step clock
  // ---------------------------------------------------------------------
  function FixedClock(stepMs, maxSteps) {
    this.stepMs = stepMs || STEP_MS;
    this.maxSteps = maxSteps || MAX_STEPS_PER_TICK;
    this.acc = 0;
    this.last = null;
  }

  FixedClock.prototype.reset = function () {
    this.acc = 0;
    this.last = null;
  };

  /** Whole 60 Hz steps owed for timestamp `ts`. Forgets time whenever not running. */
  FixedClock.prototype.advance = function (ts, running) {
    if (!running || typeof ts !== 'number' || !isFinite(ts)) {
      this.reset();
      return 0;
    }
    if (this.last === null) {
      this.last = ts;
      return 0;
    }
    var delta = ts - this.last;
    this.last = ts;
    if (delta < 0) delta = 0;
    if (delta > MAX_FRAME_MS) delta = MAX_FRAME_MS;
    this.acc += delta;
    var steps = 0;
    while (this.acc >= this.stepMs && steps < this.maxSteps) {
      this.acc -= this.stepMs;
      steps++;
    }
    if (this.acc >= this.stepMs) this.acc = 0;
    return steps;
  };

  function nextFocusIndex(count, index, backwards) {
    if (count <= 0) return -1;
    if (index < 0 || index >= count) return backwards ? count - 1 : 0;
    return (index + (backwards ? -1 : 1) + count) % count;
  }

  // ---------------------------------------------------------------------
  // Versioned personal stats
  // ---------------------------------------------------------------------
  function defaultStats() {
    var scores = [];
    for (var i = 0; i < VOYAGES.length; i++) scores.push(0);
    return {
      v: STATS_VERSION,
      bestVoyage: 0,
      bestStreak: 0,
      bestScore: 0,
      runsCompleted: 0,
      scores: scores,
      audio: { muted: false, volume: 1 }
    };
  }

  function clampInt(value, min, max, fallback) {
    var n = Number(value);
    if (typeof value === 'boolean' || value === null || !isFinite(n)) return fallback;
    n = Math.floor(n);
    return Math.min(max, Math.max(min, n));
  }

  /** Clean stats object, or null when the payload cannot be trusted. */
  function sanitizeStats(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    if (raw.v !== STATS_VERSION) return null;
    var out = defaultStats();
    var total = 0;
    for (var i = 0; i < out.scores.length; i++) {
      var s = Array.isArray(raw.scores) ? clampInt(raw.scores[i], 0, 100, 0) : 0;
      out.scores[i] = s;
      total += s;
    }
    out.bestScore = total;
    out.bestVoyage = clampInt(raw.bestVoyage, 0, VOYAGES.length, 0);
    out.bestStreak = clampInt(raw.bestStreak, 0, 1000000, 0);
    out.runsCompleted = clampInt(raw.runsCompleted, 0, 1000000, 0);
    if (raw.audio && typeof raw.audio === 'object') {
      out.audio.muted = raw.audio.muted === true;
      var vol = Number(raw.audio.volume);
      out.audio.volume = (typeof raw.audio.volume === 'number' && isFinite(vol)) ? Math.min(1, Math.max(0, vol)) : 1;
    }
    return out;
  }

  function getStorage() {
    try {
      if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
    } catch (e) {}
    return null;
  }

  function StatsStore(storage, key) {
    this.storage = storage || null;
    this.key = key || STATS_KEY;
    this.stats = defaultStats();
    this.recovered = false;
    this.persistent = !!this.storage;
  }

  StatsStore.prototype.load = function () {
    this.stats = defaultStats();
    this.recovered = false;
    if (!this.storage) {
      this.persistent = false;
      return this.stats;
    }
    var text = null;
    try {
      text = this.storage.getItem(this.key);
    } catch (e) {
      this.persistent = false;
      return this.stats;
    }
    if (text === null || text === undefined) return this.stats;
    var parsed = null;
    try {
      parsed = JSON.parse(text);
    } catch (e2) {
      parsed = null;
    }
    var clean = sanitizeStats(parsed);
    if (clean) this.stats = clean;
    else this.recovered = true;
    return this.stats;
  };

  StatsStore.prototype.save = function () {
    if (!this.storage) {
      this.persistent = false;
      return false;
    }
    var payload = JSON.stringify(this.stats);
    try {
      this.storage.setItem(this.key, payload);
      this.persistent = true;
      return true;
    } catch (e) {
      this.persistent = false;
      return false;
    }
  };

  StatsStore.prototype.recordCertify = function (voyIdx, points, streak) {
    var st = this.stats;
    if (voyIdx >= 0 && voyIdx < st.scores.length) {
      st.scores[voyIdx] = Math.max(st.scores[voyIdx], clampInt(points, 0, 100, 0));
    }
    var total = 0;
    for (var i = 0; i < st.scores.length; i++) total += st.scores[i];
    st.bestScore = total;
    st.bestVoyage = Math.max(st.bestVoyage, voyIdx + 1);
    st.bestStreak = Math.max(st.bestStreak, clampInt(streak, 0, 1000000, 0));
    return this.save();
  };

  StatsStore.prototype.recordRun = function () {
    this.stats.runsCompleted = Math.min(1000000, this.stats.runsCompleted + 1);
    return this.save();
  };

  StatsStore.prototype.setAudio = function (muted, volume) {
    this.stats.audio.muted = !!muted;
    this.stats.audio.volume = Math.min(1, Math.max(0, Number(volume) || 0));
    return this.save();
  };

  // ---------------------------------------------------------------------
  // Bench (game controller)
  // ---------------------------------------------------------------------
  function Bench(canvas, ui, env) {
    env = env || {};
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.ui = ui || {};
    this.win = typeof window !== 'undefined' ? window : null;
    this.doc = typeof document !== 'undefined' ? document : null;

    this.voyIdx = 0;
    this.trim = TRIM_DEFAULT;
    this.fusee = FUSEE_DEFAULT;
    this.osc = 0;
    this.tickPhase = 0;
    this.benchSteps = 0; // 60 Hz steps spent in PLAYING
    this.attempts = 0;
    this.streak = 0;
    this.lastResult = '';
    this.certified = false;

    this.fsm = new SessionFSM(STATE.START);
    this.clock = new FixedClock(STEP_MS, MAX_STEPS_PER_TICK);
    this.store = new StatsStore(env.storage !== undefined ? env.storage : getStorage());
    this.store.load();

    this.muted = this.store.stats.audio.muted;
    this.volume = this.store.stats.audio.volume;
    this.audioCtx = null;
    this.voices = [];

    this.overlayStack = [];
    this.hubPaused = false;
    this.cleanups = [];
    this.rafId = 0;
    this.destroyed = false;

    var self = this;
    this.fsm.on(function (to, from) { self.onStateChange(to, from); });

    this.loadVoyage(0);
    this.bindEvents();
    this.render();
  }

  Bench.prototype.listen = function (target, type, fn, opts) {
    if (!target || !target.addEventListener) return;
    target.addEventListener(type, fn, opts);
    this.cleanups.push(function () { target.removeEventListener(type, fn, opts); });
  };

  Bench.prototype.drift = function () {
    return calcDrift(VOYAGES[this.voyIdx], this.trim, this.fusee);
  };

  // Audio --------------------------------------------------------------
  Bench.prototype.ensureAudio = function () {
    if (this.audioCtx || !this.win) return this.audioCtx;
    try {
      var AC = this.win.AudioContext || this.win.webkitAudioContext;
      if (AC) this.audioCtx = new AC();
    } catch (e) {
      this.audioCtx = null;
    }
    return this.audioCtx;
  };

  Bench.prototype.suspendAudio = function () {
    var ctx = this.audioCtx;
    if (ctx && ctx.state === 'running' && typeof ctx.suspend === 'function') {
      try {
        var p = ctx.suspend();
        if (p && typeof p.catch === 'function') p.catch(noop);
      } catch (e) {}
    }
  };

  Bench.prototype.resumeAudio = function () {
    var ctx = this.audioCtx;
    if (ctx && ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      try {
        var p = ctx.resume();
        if (p && typeof p.catch === 'function') p.catch(noop);
      } catch (e) {}
    }
  };

  Bench.prototype.stopVoices = function () {
    var list = this.voices;
    this.voices = [];
    for (var i = 0; i < list.length; i++) {
      try { list[i].stop(); } catch (e) {}
    }
  };

  Bench.prototype.playTone = function (freq, type, duration, peak) {
    if (this.muted || this.volume <= 0 || this.destroyed) return;
    if (this.fsm.isFrozenPlay()) return;
    try {
      var ctx = this.ensureAudio();
      if (!ctx) return;
      if (ctx.state === 'suspended') this.resumeAudio();
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      var self = this;
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      gain.gain.setValueAtTime((peak || 0.06) * this.volume, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      this.voices.push(osc);
      osc.onended = function () {
        var at = self.voices.indexOf(osc);
        if (at !== -1) self.voices.splice(at, 1);
      };
      osc.start();
      osc.stop(ctx.currentTime + duration);
    } catch (e) {}
  };

  Bench.prototype.setMuted = function (muted) {
    this.muted = !!muted;
    if (this.muted) this.stopVoices();
    this.store.setAudio(this.muted, this.volume);
    this.render();
  };

  Bench.prototype.setVolume = function (volume) {
    var n = Number(volume);
    if (!isFinite(n)) return;
    this.volume = Math.min(1, Math.max(0, n));
    this.store.setAudio(this.muted, this.volume);
  };

  Bench.prototype.applyAudioConfig = function (cfg) {
    if (!cfg || typeof cfg !== 'object') return;
    if (cfg.volume !== undefined && cfg.volume !== null) this.setVolume(cfg.volume);
    if (typeof cfg.muted === 'boolean') this.setMuted(cfg.muted);
  };

  // Hub bridge ---------------------------------------------------------
  Bench.prototype.postHub = function (message) {
    var w = this.win;
    if (!w || !w.parent || w.parent === w) return;
    try {
      var origin = (w.location && w.location.origin && w.location.origin !== 'null') ? w.location.origin : '*';
      w.parent.postMessage(message, origin);
    } catch (e) {}
  };

  Bench.prototype.onMessage = function (e) {
    var d = e && e.data;
    var w = this.win;
    if (!d || typeof d !== 'object' || typeof d.type !== 'string' || this.destroyed) return;
    if (w) {
      if (w.parent && w.parent !== w && e.source !== w.parent) return;
      if (w.location && w.location.origin && w.location.origin !== 'null' && e.origin && e.origin !== 'null' && e.origin !== w.location.origin) return;
    }
    switch (d.type) {
      case 'ARCADEVERSE_PAUSE':
        this.pause('hub');
        break;
      case 'ARCADEVERSE_RESUME':
        if (this.fsm.state === STATE.PAUSED) this.fsm.go(STATE.PLAYING, 'hub');
        break;
      case 'ARCADEVERSE_AUDIO_CONFIG':
        this.applyAudioConfig(d);
        break;
      case 'ARCADEVERSE_SET_VOLUME':
        this.setVolume(d.volume);
        break;
      case 'ARCADEVERSE_TEARDOWN':
        this.destroy();
        break;
      default:
        break;
    }
  };

  // Session control ----------------------------------------------------
  Bench.prototype.beginSession = function () {
    return this.fsm.go(STATE.PLAYING, 'start');
  };

  Bench.prototype.pause = function (reason) {
    if (this.fsm.state !== STATE.PLAYING) return false;
    return this.fsm.go(STATE.PAUSED, reason || 'pause');
  };

  Bench.prototype.resume = function () {
    if (this.fsm.state !== STATE.PAUSED) return false;
    return this.fsm.go(STATE.PLAYING, 'resume');
  };

  Bench.prototype.togglePause = function () {
    return this.fsm.togglePause();
  };

  Bench.prototype.openHelp = function () {
    if (this.fsm.state === STATE.HELP) return false;
    return this.fsm.go(STATE.HELP, 'help-open');
  };

  Bench.prototype.closeHelp = function () {
    if (this.fsm.state !== STATE.HELP) return false;
    return this.fsm.go(this.fsm.returnTo, 'help-close');
  };

  Bench.prototype.onEscape = function () {
    var st = this.fsm.state;
    if (st === STATE.PLAYING) this.pause('escape');
    else if (st === STATE.PAUSED) this.resume();
    else if (st === STATE.HELP) this.closeHelp();
  };

  Bench.prototype.onStateChange = function (to, from) {
    this.clock.reset();

    if (to === STATE.PAUSED || to === STATE.HELP) this.suspendAudio();
    else this.resumeAudio();

    var frozen = this.fsm.isFrozenPlay();
    if (frozen !== this.hubPaused) {
      this.hubPaused = frozen;
      this.postHub({ type: frozen ? 'ARCADEVERSE_GAME_PAUSED' : 'ARCADEVERSE_GAME_RESUMED' });
    }

    this.render();
    var notes = {};
    notes[STATE.PLAYING] = from === STATE.START ? 'Calibration started.' : 'Bench running.';
    notes[STATE.PAUSED] = 'Bench paused. Balance wheel and timers frozen.';
    notes[STATE.HELP] = 'How to play opened.';
    notes[STATE.OVER] = 'All twelve voyages certified.';
    notes[STATE.START] = 'Ready to start.';
    this.announce(notes[to]);
  };

  Bench.prototype.announce = function (message) {
    if (this.ui.live && message) this.ui.live.textContent = message;
  };

  // Voyage control -----------------------------------------------------
  Bench.prototype.syncSliders = function () {
    if (this.ui.trimSlider) this.ui.trimSlider.value = String(this.trim);
    if (this.ui.fuseeSlider) this.ui.fuseeSlider.value = String(this.fusee);
  };

  Bench.prototype.setBanner = function (cls, text) {
    this.certified = cls === 'ok';
    if (this.ui.banner) {
      this.ui.banner.className = 'status-banner' + (cls ? ' ' + cls : '');
      this.ui.banner.textContent = text;
    }
  };

  Bench.prototype.loadVoyage = function (idx) {
    this.voyIdx = idx;
    this.attempts = 0;
    this.certified = false;
    if (this.ui.btnNext) this.ui.btnNext.disabled = true;
    this.setBanner('', 'Trim bimetallic weights to hold drift within +/- 0.8 s/day.');
    this.updateHUD();
  };

  /** Instant clean restart: voyage 1, default sliders, zeroed clocks, no stray tones. */
  Bench.prototype.restart = function () {
    this.stopVoices();
    this.clock.reset();
    this.trim = TRIM_DEFAULT;
    this.fusee = FUSEE_DEFAULT;
    this.osc = 0;
    this.tickPhase = 0;
    this.benchSteps = 0;
    this.streak = 0;
    this.syncSliders();
    this.loadVoyage(0);
    this.fsm.go(STATE.PLAYING, 'restart');
    this.render();
    return true;
  };

  Bench.prototype.setTrim = function (value) {
    if (this.fsm.state !== STATE.PLAYING) return false;
    var n = Number(value);
    if (!isFinite(n)) return false;
    this.trim = Math.min(50, Math.max(-50, Math.round(n)));
    this.updateHUD();
    return true;
  };

  Bench.prototype.setFusee = function (value) {
    if (this.fsm.state !== STATE.PLAYING) return false;
    var n = Number(value);
    if (!isFinite(n)) return false;
    this.fusee = Math.min(100, Math.max(30, Math.round(n)));
    this.updateHUD();
    return true;
  };

  Bench.prototype.lockCalibration = function () {
    if (this.fsm.state !== STATE.PLAYING) return false;
    this.attempts++;
    var d = Math.abs(this.drift());
    if (d <= DRIFT_LIMIT) {
      this.streak = this.attempts === 1 ? this.streak + 1 : 0;
      var points = scoreForDrift(d);
      this.store.recordCertify(this.voyIdx, points, this.streak);
      this.setBanner('ok', 'Chronometer certified! Drift ' + d.toFixed(2) + ' s/d.');
      this.playTone(660, 'sine', 0.18);
      this.postHub({ type: 'ARCADEVERSE_GAME_SCORE', score: this.store.stats.bestScore });
      if (this.voyIdx >= VOYAGES.length - 1) {
        this.store.recordRun();
        this.fsm.go(STATE.OVER, 'complete');
      } else if (this.ui.btnNext) {
        this.ui.btnNext.disabled = false;
      }
    } else {
      this.streak = 0;
      this.setBanner('bad', 'Drift ' + d.toFixed(2) + ' s/d exceeds +/- 0.8 s/d.');
      this.playTone(160, 'sawtooth', 0.16, 0.04);
    }
    this.updateHUD();
    return true;
  };

  Bench.prototype.nextVoyage = function () {
    if (this.fsm.state !== STATE.PLAYING || !this.certified) return false;
    if (this.voyIdx >= VOYAGES.length - 1) return false;
    this.loadVoyage(this.voyIdx + 1);
    return true;
  };

  Bench.prototype.formatBench = function () {
    var secs = Math.floor(this.benchSteps / 60);
    var m = Math.floor(secs / 60);
    var s = secs % 60;
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  };

  Bench.prototype.updateHUD = function () {
    var u = this.ui;
    var d = this.drift();
    if (u.voyLabel) u.voyLabel.textContent = (this.voyIdx + 1) + ' / ' + VOYAGES.length;
    if (u.tempVal) u.tempVal.textContent = VOYAGES[this.voyIdx].temp.toFixed(1) + ' C';
    if (u.driftVal) u.driftVal.textContent = (d >= 0 ? '+' : '') + d.toFixed(2) + ' s/d';
    if (u.trimReadout) u.trimReadout.textContent = String(this.trim);
    if (u.fuseeReadout) u.fuseeReadout.textContent = String(this.fusee);
    if (u.benchVal) u.benchVal.textContent = this.formatBench();
  };

  // Simulation ---------------------------------------------------------
  /** One 60 Hz step: swings the balance wheel, advances the bench timer, ticks. */
  Bench.prototype.step = function () {
    this.osc += OSC_STEP;
    this.benchSteps++;
    // One audible tick per half swing (each time the wheel reverses).
    var phase = Math.floor((this.osc + Math.PI / 2) / Math.PI);
    if (phase !== this.tickPhase) {
      this.tickPhase = phase;
      this.playTone(1900, 'square', 0.02, 0.012);
    }
    if (this.benchSteps % 60 === 0) this.updateHUD();
  };

  Bench.prototype.tick = function (ts) {
    if (this.destroyed) return 0;
    var steps = this.clock.advance(ts, this.fsm.state === STATE.PLAYING);
    for (var i = 0; i < steps; i++) this.step();
    return steps;
  };

  // Rendering ----------------------------------------------------------
  Bench.prototype.draw = function () {
    var ctx = this.ctx;
    var canvas = this.canvas;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    var cx = canvas.width / 2;
    var cy = canvas.height / 2;
    var angle = Math.sin(this.osc) * 0.9;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(0, 0, 120, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-120, 0); ctx.lineTo(120, 0); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -120); ctx.lineTo(0, 120); ctx.stroke();
    ctx.restore();
  };

  Bench.prototype.statsLine = function () {
    var st = this.store.stats;
    var line = 'Best voyage ' + st.bestVoyage + '/' + VOYAGES.length +
      '  |  Score ' + st.bestScore + '/' + (VOYAGES.length * 100) +
      '  |  Best streak ' + st.bestStreak +
      '  |  Runs ' + st.runsCompleted;
    if (!this.store.persistent) line += '  |  Progress not saved';
    return line;
  };

  Bench.prototype.render = function () {
    var u = this.ui;
    var fsm = this.fsm;
    if (!this.doc || this.destroyed) return;

    if (u.btnPause) {
      var paused = fsm.state === STATE.PAUSED;
      u.btnPause.setAttribute('aria-pressed', paused ? 'true' : 'false');
      if (u.btnPauseLabel) u.btnPauseLabel.textContent = paused ? 'Resume' : 'Pause';
    }
    if (u.btnSound) {
      u.btnSound.setAttribute('aria-pressed', this.muted ? 'true' : 'false');
      if (u.btnSoundLabel) u.btnSoundLabel.textContent = this.muted ? 'Sound off' : 'Sound on';
    }
    if (u.btnPauseSound) u.btnPauseSound.textContent = this.muted ? 'Sound: off' : 'Sound: on';
    if (u.workspace) {
      u.workspace.setAttribute('data-session', fsm.state.toLowerCase());
    }

    var helpStart = fsm.state === STATE.START || (fsm.state === STATE.HELP && fsm.returnTo === STATE.START);
    if (u.helpPrimary) u.helpPrimary.textContent = helpStart ? 'Start Calibration' : 'Back to bench';
    if (u.helpStats) u.helpStats.textContent = this.statsLine();
    if (u.overStats) u.overStats.textContent = this.statsLine();
    this.updateHUD();
    this.syncOverlays(overlayChain(fsm.state, fsm.returnTo));
  };

  Bench.prototype.canFocus = function (el) {
    if (!el || !el.focus || !this.doc || !this.doc.contains(el)) return false;
    if (el.disabled) return false;
    for (var n = el; n && n.nodeType === 1; n = n.parentNode) {
      if (n.hasAttribute('inert') || n.classList.contains('hidden')) return false;
    }
    return true;
  };

  Bench.prototype.focusSafe = function (el) {
    if (this.canFocus(el)) {
      try { el.focus({ preventScroll: true }); return true; } catch (e) {}
    }
    return false;
  };

  Bench.prototype.syncOverlays = function (chain) {
    var u = this.ui;
    var els = u.overlays;
    var doc = this.doc;
    if (!els || !doc) return;
    var stack = this.overlayStack;

    var common = 0;
    while (common < stack.length && common < chain.length && stack[common].name === chain[common]) common++;
    var popped = stack.splice(common);
    var pushed = false;
    var active = doc.activeElement;
    for (var j = common; j < chain.length; j++) {
      stack.push({ name: chain[j], opener: active });
      pushed = true;
    }

    var topName = stack.length ? stack[stack.length - 1].name : null;
    var names = ['help', 'pause', 'over'];
    for (var i = 0; i < names.length; i++) {
      var el = els[names[i]];
      if (!el) continue;
      var visible = names[i] === topName;
      el.classList.toggle('hidden', !visible);
      el.setAttribute('aria-hidden', visible ? 'false' : 'true');
    }

    // Everything behind an open overlay is inert: no keyboard, pointer or AT access.
    var chrome = u.chrome || [];
    for (var k = 0; k < chrome.length; k++) {
      if (stack.length) chrome[k].setAttribute('inert', '');
      else chrome[k].removeAttribute('inert');
    }

    if (pushed && topName) {
      var top = els[topName];
      this.focusSafe(top && top.querySelector('[data-autofocus]'));
    } else if (popped.length) {
      var opener = popped[0].opener;
      if (topName) {
        var topEl = els[topName];
        if (!(opener && topEl && topEl.contains(opener) && this.focusSafe(opener))) {
          this.focusSafe(topEl && topEl.querySelector('[data-autofocus]'));
        }
      } else if (!this.focusSafe(opener)) {
        this.focusSafe(this.canvas);
      }
    }
  };

  Bench.prototype.trapTab = function (e) {
    var stack = this.overlayStack;
    if (!stack.length || !this.ui.overlays) return;
    var top = this.ui.overlays[stack[stack.length - 1].name];
    if (!top) return;
    var nodes = top.querySelectorAll(FOCUSABLE);
    var list = [];
    for (var i = 0; i < nodes.length; i++) {
      if (!nodes[i].disabled) list.push(nodes[i]);
    }
    e.preventDefault();
    if (!list.length) return;
    var idx = nextFocusIndex(list.length, list.indexOf(this.doc.activeElement), e.shiftKey);
    list[idx].focus();
  };

  Bench.prototype.lightLegend = function (code, on) {
    var rows = this.ui.legendRows;
    if (!rows) return;
    for (var i = 0; i < rows.length; i++) {
      var codes = (rows[i].getAttribute('data-codes') || '').split(' ');
      if (codes.indexOf(code) !== -1) rows[i].classList.toggle('lit', on);
    }
  };

  // Input --------------------------------------------------------------
  Bench.prototype.onKeyDown = function (e) {
    if (this.destroyed || e.ctrlKey || e.metaKey || e.altKey) return;
    var code = e.code;
    var st = this.fsm.state;
    var t = e.target || {};
    var tag = t.tagName ? t.tagName.toLowerCase() : '';
    // Text fields keep their keys; range sliders still get the global shortcuts.
    if (tag === 'textarea' || tag === 'select' || (tag === 'input' && t.type !== 'range')) return;

    if (st === STATE.HELP) this.lightLegend(code, true);

    if (code === 'Tab' && this.overlayStack.length) {
      this.trapTab(e);
      return;
    }
    if (code === 'Escape') {
      if (!e.repeat) this.onEscape();
      return;
    }
    if (e.repeat && (code === 'KeyP' || code === 'KeyH' || code === 'KeyM' || code === 'KeyR')) return;

    if (code === 'KeyP') {
      e.preventDefault();
      this.togglePause();
    } else if (code === 'KeyH' || (code === 'Slash' && e.shiftKey)) {
      e.preventDefault();
      if (st === STATE.HELP) this.closeHelp();
      else this.openHelp();
    } else if (code === 'KeyM') {
      this.setMuted(!this.muted);
    } else if (code === 'KeyR') {
      if (st === STATE.PLAYING || st === STATE.PAUSED || st === STATE.OVER) {
        e.preventDefault();
        this.restart();
      }
    }
  };

  Bench.prototype.onKeyUp = function (e) {
    this.lightLegend(e.code, false);
  };

  Bench.prototype.bindEvents = function () {
    var self = this;
    var win = this.win;
    var doc = this.doc;
    var u = this.ui;
    if (!win || !doc) return;

    this.listen(win, 'keydown', function (e) { self.onKeyDown(e); });
    this.listen(win, 'keyup', function (e) { self.onKeyUp(e); });
    this.listen(win, 'message', function (e) { self.onMessage(e); });
    this.listen(win, 'blur', function () { self.pause('blur'); });
    this.listen(win, 'pagehide', function () { self.pause('pagehide'); });
    this.listen(doc, 'visibilitychange', function () {
      if (doc.hidden) self.pause('hidden');
    });

    function click(el, fn) { self.listen(el, 'click', fn); }

    this.listen(u.trimSlider, 'input', function (e) { self.setTrim(e.target.value); });
    this.listen(u.fuseeSlider, 'input', function (e) { self.setFusee(e.target.value); });
    click(u.btnCal, function () { self.lockCalibration(); });
    click(u.btnReset, function () { self.restart(); });
    click(u.btnNext, function () { self.nextVoyage(); });
    click(u.btnPause, function () { self.togglePause(); });
    click(u.btnHelp, function () { self.openHelp(); });
    click(u.btnSound, function () { self.setMuted(!self.muted); });
    click(u.btnResume, function () { self.resume(); });
    click(u.btnPauseHelp, function () { self.openHelp(); });
    click(u.btnPauseRestart, function () { self.restart(); });
    click(u.btnPauseSound, function () { self.setMuted(!self.muted); });
    click(u.btnAgain, function () { self.restart(); });
    click(u.helpPrimary, function () {
      if (self.fsm.state === STATE.START || self.fsm.returnTo === STATE.START) self.beginSession();
      else self.closeHelp();
    });

    // Ask the hub for its mute and master-volume state.
    this.postHub({ type: 'ARCADEVERSE_REQUEST_AUDIO_CONFIG' });
    this.runLoop();
  };

  Bench.prototype.runLoop = function () {
    var self = this;
    var win = this.win;
    if (!win || typeof win.requestAnimationFrame !== 'function') return;
    function frame(ts) {
      if (self.destroyed) return;
      self.tick(ts);
      self.draw();
      self.rafId = win.requestAnimationFrame(frame);
    }
    this.rafId = win.requestAnimationFrame(frame);
  };

  /** Release the frame loop, every listener, oscillators and the AudioContext. */
  Bench.prototype.destroy = function () {
    if (this.destroyed) return;
    this.destroyed = true;
    if (this.rafId && this.win && typeof this.win.cancelAnimationFrame === 'function') {
      this.win.cancelAnimationFrame(this.rafId);
    }
    this.rafId = 0;
    var cleanups = this.cleanups;
    this.cleanups = [];
    for (var i = 0; i < cleanups.length; i++) {
      try { cleanups[i](); } catch (e) {}
    }
    this.stopVoices();
    if (this.audioCtx && this.audioCtx.state !== 'closed') {
      try {
        var p = this.audioCtx.close();
        if (p && typeof p.catch === 'function') p.catch(noop);
      } catch (e2) {}
    }
    this.audioCtx = null;
    this.clock.reset();
    this.overlayStack = [];
    this.fsm.listeners = [];
    var chrome = this.ui.chrome || [];
    for (var k = 0; k < chrome.length; k++) chrome[k].removeAttribute('inert');
  };

  // Browser bootstrapper
  var current = null;
  if (typeof document !== 'undefined') {
    document.addEventListener('DOMContentLoaded', function () {
      var canvas = document.getElementById('clock-canvas');
      if (!canvas) return;
      var byId = function (id) { return document.getElementById(id); };
      var ui = {
        voyLabel: byId('voy-label'),
        tempVal: byId('temp-val'),
        driftVal: byId('drift-val'),
        benchVal: byId('bench-val'),
        trimSlider: byId('trim-slider'),
        fuseeSlider: byId('fusee-slider'),
        trimReadout: byId('trim-readout'),
        fuseeReadout: byId('fusee-readout'),
        btnCal: byId('btn-cal'),
        btnReset: byId('btn-reset'),
        btnNext: byId('btn-next'),
        btnPause: byId('btn-pause'),
        btnPauseLabel: byId('btn-pause-label'),
        btnHelp: byId('btn-help'),
        btnSound: byId('btn-sound'),
        btnSoundLabel: byId('btn-sound-label'),
        btnResume: byId('btn-resume'),
        btnPauseHelp: byId('btn-pause-help'),
        btnPauseRestart: byId('btn-pause-restart'),
        btnPauseSound: byId('btn-pause-sound'),
        btnAgain: byId('btn-again'),
        helpPrimary: byId('btn-close-help'),
        helpStats: byId('help-stats'),
        overStats: byId('over-stats'),
        banner: byId('status-banner'),
        live: byId('sr-status'),
        workspace: document.querySelector('.workspace'),
        overlays: { help: byId('help-modal'), pause: byId('pause-modal'), over: byId('over-modal') },
        chrome: Array.prototype.slice.call(document.querySelectorAll('[data-chrome]')),
        legendRows: Array.prototype.slice.call(document.querySelectorAll('[data-codes]'))
      };
      current = new Bench(canvas, ui);
    });
  }

  return {
    VOYAGES: VOYAGES,
    STATE: STATE,
    STATS_KEY: STATS_KEY,
    STEP_MS: STEP_MS,
    Bench: Bench,
    SessionFSM: SessionFSM,
    FixedClock: FixedClock,
    StatsStore: StatsStore,
    calcDrift: calcDrift,
    scoreForDrift: scoreForDrift,
    defaultStats: defaultStats,
    sanitizeStats: sanitizeStats,
    overlayChain: overlayChain,
    nextFocusIndex: nextFocusIndex,
    getCurrent: function () { return current; }
  };
});
