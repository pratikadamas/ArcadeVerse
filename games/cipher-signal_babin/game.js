'use strict';

/**
 * Cipher Signal - RF spectrum stealth arcade.
 * Session layer: state machine, fixed-step clock, pause freeze, focus-trapped
 * overlays, hub audio bridge, versioned personal stats and lifecycle teardown.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.CipherSignal = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  var W = 900;
  var H = 520;
  var STEP = 1 / 60;
  var STEP_MS = 1000 / 60;
  var MAX_FRAME_MS = 100;
  var MAX_STEPS_PER_TICK = 6;
  var STATS_KEY = 'cipher-signal-stats-v1';
  var STATS_VERSION = 1;
  var FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

  var STATE = { START: 'START', PLAYING: 'PLAYING', PAUSED: 'PAUSED', HELP: 'HELP_MODAL', OVER: 'GAME_OVER' };
  var ALLOWED = {};
  ALLOWED[STATE.START] = [STATE.PLAYING, STATE.HELP];
  ALLOWED[STATE.PLAYING] = [STATE.PAUSED, STATE.HELP, STATE.OVER];
  ALLOWED[STATE.PAUSED] = [STATE.PLAYING, STATE.HELP];
  ALLOWED[STATE.HELP] = [STATE.START, STATE.PLAYING, STATE.PAUSED, STATE.OVER];
  ALLOWED[STATE.OVER] = [STATE.PLAYING, STATE.HELP];

  var GAME_CODES = ['KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight', 'Space'];

  function noop() {}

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

  /** True while a live run is held still by pause, or by help opened over it. */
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
    return {
      v: STATS_VERSION,
      bestPackets: 0,
      bestStage: 0, // most jammers faced in a run
      bestSurvival: 0, // longest run in seconds
      runsCompleted: 0,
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
    out.bestPackets = clampInt(raw.bestPackets, 0, 1000000, 0);
    out.bestStage = clampInt(raw.bestStage, 0, 3, 0);
    out.bestSurvival = clampInt(raw.bestSurvival, 0, 10000000, 0);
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

  StatsStore.prototype.recordRun = function (packets, stage, survivalSec) {
    var st = this.stats;
    st.bestPackets = Math.max(st.bestPackets, clampInt(packets, 0, 1000000, 0));
    st.bestStage = Math.max(st.bestStage, clampInt(stage, 0, 3, 0));
    st.bestSurvival = Math.max(st.bestSurvival, clampInt(survivalSec, 0, 10000000, 0));
    st.runsCompleted = Math.min(1000000, st.runsCompleted + 1);
    return this.save();
  };

  StatsStore.prototype.setAudio = function (muted, volume) {
    this.stats.audio.muted = !!muted;
    this.stats.audio.volume = Math.min(1, Math.max(0, Number(volume) || 0));
    return this.save();
  };

  // ---------------------------------------------------------------------
  // Game
  // ---------------------------------------------------------------------
  function Game(canvas, ui, env) {
    env = env || {};
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.ui = ui || {};
    this.win = typeof window !== 'undefined' ? window : null;
    this.doc = typeof document !== 'undefined' ? document : null;

    this.keys = {};
    this.touch = { left: false, right: false, tx: false };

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

    this.resetRun();
    this.bindEvents();
    this.render();
  }

  Game.prototype.listen = function (target, type, fn, opts) {
    if (!target || !target.addEventListener) return;
    target.addEventListener(type, fn, opts);
    this.cleanups.push(function () { target.removeEventListener(type, fn, opts); });
  };

  /** Purge every transient piece of a run: entities, timers, input, tones, clock. */
  Game.prototype.resetRun = function () {
    this.stopVoices();
    this.clearInput();
    this.clock.reset();
    this.carrierX = 450;
    this.packets = 0;
    this.burstProg = 0;
    this.integrity = 100;
    this.waterfall = [];
    this.wfTimer = 0;
    this.beepTimer = 0;
    this.steps = 0;
    this.jammed = false;
    this.maxJammers = 2;
    this.committed = false;
    this.jammers = [
      { x: 180, w: 90, vx: 130 },
      { x: 640, w: 110, vx: -155 }
    ];
    this.updateHud();
  };

  Game.prototype.clearInput = function () {
    this.keys = {};
    this.touch.left = false;
    this.touch.right = false;
    this.touch.tx = false;
  };

  // Audio --------------------------------------------------------------
  Game.prototype.ensureAudio = function () {
    if (this.audioCtx || !this.win) return this.audioCtx;
    try {
      var AC = this.win.AudioContext || this.win.webkitAudioContext;
      if (AC) this.audioCtx = new AC();
    } catch (e) {
      this.audioCtx = null;
    }
    return this.audioCtx;
  };

  Game.prototype.suspendAudio = function () {
    var ctx = this.audioCtx;
    if (ctx && ctx.state === 'running' && typeof ctx.suspend === 'function') {
      try {
        var p = ctx.suspend();
        if (p && typeof p.catch === 'function') p.catch(noop);
      } catch (e) {}
    }
  };

  Game.prototype.resumeAudio = function () {
    var ctx = this.audioCtx;
    if (ctx && ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      try {
        var p = ctx.resume();
        if (p && typeof p.catch === 'function') p.catch(noop);
      } catch (e) {}
    }
  };

  Game.prototype.stopVoices = function () {
    var list = this.voices;
    this.voices = [];
    for (var i = 0; i < list.length; i++) {
      try { list[i].stop(); } catch (e) {}
    }
  };

  Game.prototype.playTone = function (freq, type, duration, peak) {
    if (this.muted || this.volume <= 0 || this.destroyed) return;
    if (this.fsm.isFrozenPlay()) return;
    try {
      var ctx = this.ensureAudio();
      if (!ctx) return;
      if (ctx.state === 'suspended') this.resumeAudio();
      var osc = ctx.createOscillator();
      var g = ctx.createGain();
      var self = this;
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      g.gain.setValueAtTime((peak || 0.06) * this.volume, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
      osc.connect(g);
      g.connect(ctx.destination);
      this.voices.push(osc);
      osc.onended = function () {
        var at = self.voices.indexOf(osc);
        if (at !== -1) self.voices.splice(at, 1);
      };
      osc.start();
      osc.stop(ctx.currentTime + duration);
    } catch (e) {}
  };

  Game.prototype.setMuted = function (muted) {
    this.muted = !!muted;
    if (this.muted) this.stopVoices();
    this.store.setAudio(this.muted, this.volume);
    this.render();
  };

  Game.prototype.setVolume = function (volume) {
    var n = Number(volume);
    if (!isFinite(n)) return;
    this.volume = Math.min(1, Math.max(0, n));
    this.store.setAudio(this.muted, this.volume);
  };

  Game.prototype.applyAudioConfig = function (cfg) {
    if (!cfg || typeof cfg !== 'object') return;
    if (cfg.volume !== undefined && cfg.volume !== null) this.setVolume(cfg.volume);
    if (typeof cfg.muted === 'boolean') this.setMuted(cfg.muted);
  };

  // Hub bridge ---------------------------------------------------------
  Game.prototype.postHub = function (message) {
    var w = this.win;
    if (!w || !w.parent || w.parent === w) return;
    try {
      var origin = (w.location && w.location.origin && w.location.origin !== 'null') ? w.location.origin : '*';
      w.parent.postMessage(message, origin);
    } catch (e) {}
  };

  Game.prototype.onMessage = function (e) {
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
  Game.prototype.beginSession = function () {
    return this.fsm.go(STATE.PLAYING, 'start');
  };

  Game.prototype.pause = function (reason) {
    if (this.fsm.state !== STATE.PLAYING) return false;
    return this.fsm.go(STATE.PAUSED, reason || 'pause');
  };

  Game.prototype.resume = function () {
    if (this.fsm.state !== STATE.PAUSED) return false;
    return this.fsm.go(STATE.PLAYING, 'resume');
  };

  Game.prototype.togglePause = function () {
    return this.fsm.togglePause();
  };

  Game.prototype.openHelp = function () {
    if (this.fsm.state === STATE.HELP) return false;
    return this.fsm.go(STATE.HELP, 'help-open');
  };

  Game.prototype.closeHelp = function () {
    if (this.fsm.state !== STATE.HELP) return false;
    return this.fsm.go(this.fsm.returnTo, 'help-close');
  };

  Game.prototype.onEscape = function () {
    var st = this.fsm.state;
    if (st === STATE.PLAYING) this.pause('escape');
    else if (st === STATE.PAUSED) this.resume();
    else if (st === STATE.HELP) this.closeHelp();
  };

  /** Commit the run to personal stats exactly once. */
  Game.prototype.commitRun = function () {
    if (this.committed) return;
    this.committed = true;
    if (this.packets > 0 || this.integrity <= 0) {
      this.store.recordRun(this.packets, this.maxJammers, Math.floor(this.steps / 60));
    }
  };

  /** Instant clean restart: commits the old run, purges everything, starts playing. */
  Game.prototype.restart = function () {
    this.commitRun();
    this.resetRun();
    this.fsm.go(STATE.PLAYING, 'restart');
    this.render();
    return true;
  };

  Game.prototype.onStateChange = function (to, from) {
    this.clock.reset();
    this.clearInput();

    if (to === STATE.PAUSED || to === STATE.HELP) this.suspendAudio();
    else this.resumeAudio();

    var frozen = this.fsm.isFrozenPlay();
    if (frozen !== this.hubPaused) {
      this.hubPaused = frozen;
      this.postHub({ type: frozen ? 'ARCADEVERSE_GAME_PAUSED' : 'ARCADEVERSE_GAME_RESUMED' });
    }

    this.render();
    var notes = {};
    notes[STATE.PLAYING] = from === STATE.START ? 'Transmission started.' : 'Signal running.';
    notes[STATE.PAUSED] = 'Paused. Jammers and timers frozen.';
    notes[STATE.HELP] = 'How to play opened.';
    notes[STATE.OVER] = 'Carrier jammed. ' + this.packets + ' packets transmitted.';
    notes[STATE.START] = 'Ready to start.';
    this.announce(notes[to]);
  };

  Game.prototype.announce = function (message) {
    if (this.ui.live && message) this.ui.live.textContent = message;
  };

  // Simulation ---------------------------------------------------------
  /** One fixed 60 Hz step; identical movement, jammer and burst rules as before. */
  Game.prototype.step = function () {
    var dt = STEP;
    var k = this.keys;
    var t = this.touch;
    this.steps++;

    if (k.KeyA || k.ArrowLeft || t.left) this.carrierX -= 320 * dt;
    if (k.KeyD || k.ArrowRight || t.right) this.carrierX += 320 * dt;
    this.carrierX = Math.max(20, Math.min(W - 20, this.carrierX));

    // Escalate jammer count
    if (this.packets >= 5 && this.jammers.length < 3) {
      this.jammers.push({ x: 420, w: 85, vx: 190 });
      this.maxJammers = this.jammers.length;
    }

    var jammed = false;
    for (var i = 0; i < this.jammers.length; i++) {
      var j = this.jammers[i];
      j.x += j.vx * dt;
      if (j.x < 10 || j.x + j.w > W - 10) j.vx *= -1;
      if (this.carrierX >= j.x && this.carrierX <= j.x + j.w) jammed = true;
    }
    this.jammed = jammed;

    var transmitting = Boolean(k.Space || t.tx);
    if (transmitting) {
      if (jammed) {
        this.integrity = Math.max(0, this.integrity - 38 * dt);
        this.burstProg = Math.max(0, this.burstProg - 0.5 * dt);
      } else {
        this.burstProg += dt * 1.15;
        this.beepTimer += dt;
        if (this.beepTimer >= 0.11) {
          this.beepTimer = 0;
          this.playTone(680 + (this.carrierX / W) * 300, 'sine', 0.06);
        }
        if (this.burstProg >= 1.0) {
          this.burstProg = 0;
          this.packets++;
          this.postHub({ type: 'ARCADEVERSE_GAME_SCORE', score: this.packets });
        }
      }
    } else if (jammed) {
      this.integrity = Math.max(0, this.integrity - 8 * dt);
    }

    this.wfTimer += dt;
    if (this.wfTimer >= 0.05) {
      this.wfTimer = 0;
      this.waterfall.unshift({
        cx: this.carrierX,
        tx: transmitting,
        jams: this.jammers.map(function (jm) { return { x: jm.x, w: jm.w }; })
      });
      if (this.waterfall.length > 85) this.waterfall.pop();
    }

    this.updateHud();

    if (this.integrity <= 0) {
      this.playTone(130, 'sawtooth', 0.3, 0.05);
      this.commitRun();
      this.postHub({ type: 'ARCADEVERSE_GAME_OVER', details: { score: this.packets } });
      this.fsm.go(STATE.OVER, 'jammed');
    }
  };

  Game.prototype.tick = function (ts) {
    if (this.destroyed) return 0;
    var n = this.clock.advance(ts, this.fsm.state === STATE.PLAYING);
    var done = 0;
    for (var i = 0; i < n; i++) {
      this.step();
      done++;
      if (this.fsm.state !== STATE.PLAYING) break;
    }
    return done;
  };

  Game.prototype.formatTime = function () {
    var secs = Math.floor(this.steps / 60);
    var m = Math.floor(secs / 60);
    var s = secs % 60;
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  };

  Game.prototype.updateHud = function () {
    var u = this.ui;
    var freqMHz = 140 + (this.carrierX / W) * 10;
    if (u.freq) u.freq.textContent = freqMHz.toFixed(2) + ' MHz';
    if (u.snr) {
      u.snr.textContent = this.jammed ? '-12 dB' : '+18 dB';
      u.snr.style.color = this.jammed ? '#f43f5e' : '#22c55e';
    }
    if (u.pkts) u.pkts.textContent = String(this.packets);
    if (u.hp) u.hp.textContent = Math.round(this.integrity) + '%';
    if (u.uptime) u.uptime.textContent = this.formatTime();
  };

  // Rendering ----------------------------------------------------------
  Game.prototype.draw = function () {
    var ctx = this.ctx;
    ctx.clearRect(0, 0, W, H);

    // Waterfall history
    for (var idx = 0; idx < this.waterfall.length; idx++) {
      var row = this.waterfall[idx];
      var y = 70 + idx * 5;
      for (var a = 0; a < row.jams.length; a++) {
        ctx.fillStyle = 'rgba(244, 63, 94, 0.35)';
        ctx.fillRect(row.jams[a].x, y, row.jams[a].w, 4);
      }
      ctx.fillStyle = row.tx ? '#06b6d4' : 'rgba(6, 182, 212, 0.25)';
      ctx.fillRect(row.cx - 3, y, 6, 4);
    }

    // Active Jammer Bands at top
    for (var b = 0; b < this.jammers.length; b++) {
      var j = this.jammers[b];
      ctx.fillStyle = 'rgba(244, 63, 94, 0.5)';
      ctx.fillRect(j.x, 20, j.w, 42);
      ctx.strokeStyle = '#f43f5e';
      ctx.strokeRect(j.x, 20, j.w, 42);
    }

    // Carrier cursor & burst bar
    ctx.strokeStyle = '#06b6d4';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(this.carrierX, 14);
    ctx.lineTo(this.carrierX, 66);
    ctx.stroke();

    ctx.fillStyle = '#0a141f';
    ctx.fillRect(this.carrierX - 24, 6, 48, 8);
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(this.carrierX - 24, 6, 48 * this.burstProg, 8);
  };

  Game.prototype.statsLine = function () {
    var st = this.store.stats;
    var line = 'Best packets ' + st.bestPackets +
      '  |  Most jammers ' + st.bestStage +
      '  |  Longest run ' + st.bestSurvival + 's' +
      '  |  Runs ' + st.runsCompleted;
    if (!this.store.persistent) line += '  |  Progress not saved';
    return line;
  };

  Game.prototype.render = function () {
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

    var helpStart = fsm.state === STATE.START || (fsm.state === STATE.HELP && fsm.returnTo === STATE.START);
    if (u.helpPrimary) u.helpPrimary.textContent = helpStart ? 'Start Transmission' : 'Back to game';
    if (u.helpStats) u.helpStats.textContent = this.statsLine();
    if (u.overStats) u.overStats.textContent = this.statsLine();
    if (u.overScore) u.overScore.textContent = 'Packets Transmitted: ' + this.packets + ' in ' + this.formatTime();
    this.updateHud();
    this.syncOverlays(overlayChain(fsm.state, fsm.returnTo));
  };

  Game.prototype.canFocus = function (el) {
    if (!el || !el.focus || !this.doc || !this.doc.contains(el)) return false;
    if (el.disabled) return false;
    for (var n = el; n && n.nodeType === 1; n = n.parentNode) {
      if (n.hasAttribute('inert') || n.classList.contains('hidden')) return false;
    }
    return true;
  };

  Game.prototype.focusSafe = function (el) {
    if (this.canFocus(el)) {
      try { el.focus({ preventScroll: true }); return true; } catch (e) {}
    }
    return false;
  };

  Game.prototype.syncOverlays = function (chain) {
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

  Game.prototype.trapTab = function (e) {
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

  Game.prototype.lightLegend = function (code, on) {
    var rows = this.ui.legendRows;
    if (!rows) return;
    for (var i = 0; i < rows.length; i++) {
      var codes = (rows[i].getAttribute('data-codes') || '').split(' ');
      if (codes.indexOf(code) !== -1) rows[i].classList.toggle('lit', on);
    }
  };

  // Input --------------------------------------------------------------
  Game.prototype.onKeyDown = function (e) {
    if (this.destroyed || e.ctrlKey || e.metaKey || e.altKey) return;
    var code = e.code;
    var st = this.fsm.state;
    var t = e.target || {};
    var tag = t.tagName ? t.tagName.toLowerCase() : '';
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
    } else if (st === STATE.PLAYING && GAME_CODES.indexOf(code) !== -1) {
      e.preventDefault();
      this.keys[code] = true;
    }
  };

  Game.prototype.onKeyUp = function (e) {
    this.keys[e.code] = false;
    this.lightLegend(e.code, false);
  };

  Game.prototype.bindTouch = function () {
    var self = this;
    var pad = this.ui.touchButtons || [];
    pad.forEach(function (btn) {
      var key = btn.getAttribute('data-touch');
      function release() { self.touch[key] = false; }
      self.listen(btn, 'pointerdown', function (e) {
        e.preventDefault();
        if (self.fsm.state !== STATE.PLAYING) return;
        self.touch[key] = true;
        try { btn.setPointerCapture(e.pointerId); } catch (_) {}
      });
      self.listen(btn, 'pointerup', release);
      self.listen(btn, 'pointercancel', release);
      self.listen(btn, 'lostpointercapture', release);
    });
  };

  Game.prototype.bindEvents = function () {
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

    click(u.btnReset, function () { self.restart(); });
    click(u.btnPause, function () { self.togglePause(); });
    click(u.btnHelp, function () { self.openHelp(); });
    click(u.btnSound, function () { self.setMuted(!self.muted); });
    click(u.btnResume, function () { self.resume(); });
    click(u.btnPauseHelp, function () { self.openHelp(); });
    click(u.btnPauseRestart, function () { self.restart(); });
    click(u.btnPauseSound, function () { self.setMuted(!self.muted); });
    click(u.btnRetry, function () { self.restart(); });
    click(u.helpPrimary, function () {
      if (self.fsm.state === STATE.START || self.fsm.returnTo === STATE.START) self.beginSession();
      else self.closeHelp();
    });

    this.bindTouch();

    // Ask the hub for its mute and master-volume state.
    this.postHub({ type: 'ARCADEVERSE_REQUEST_AUDIO_CONFIG' });
    this.runLoop();
  };

  Game.prototype.runLoop = function () {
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
  Game.prototype.destroy = function () {
    if (this.destroyed) return;
    this.commitRun();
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
    this.clearInput();
    this.clock.reset();
    this.waterfall = [];
    this.jammers = [];
    this.overlayStack = [];
    this.fsm.listeners = [];
    var chrome = this.ui.chrome || [];
    for (var k = 0; k < chrome.length; k++) chrome[k].removeAttribute('inert');
  };

  // Browser bootstrapper
  var current = null;
  if (typeof document !== 'undefined') {
    document.addEventListener('DOMContentLoaded', function () {
      var canvas = document.getElementById('cs-canvas');
      if (!canvas) return;
      var byId = function (id) { return document.getElementById(id); };
      var ui = {
        freq: byId('hud-freq'),
        snr: byId('hud-snr'),
        pkts: byId('hud-pkts'),
        hp: byId('hud-hp'),
        uptime: byId('hud-time'),
        btnReset: byId('btn-reset'),
        btnPause: byId('btn-pause'),
        btnPauseLabel: byId('btn-pause-label'),
        btnHelp: byId('btn-help'),
        btnSound: byId('btn-sound'),
        btnSoundLabel: byId('btn-sound-label'),
        btnResume: byId('btn-resume'),
        btnPauseHelp: byId('btn-pause-help'),
        btnPauseRestart: byId('btn-pause-restart'),
        btnPauseSound: byId('btn-pause-sound'),
        btnRetry: byId('btn-retry'),
        helpPrimary: byId('btn-close-help'),
        helpStats: byId('help-stats'),
        overStats: byId('over-stats'),
        overScore: byId('over-score'),
        live: byId('sr-status'),
        overlays: { help: byId('cs-modal'), pause: byId('pause-modal'), over: byId('over-modal') },
        chrome: Array.prototype.slice.call(document.querySelectorAll('[data-chrome]')),
        legendRows: Array.prototype.slice.call(document.querySelectorAll('[data-codes]')),
        touchButtons: Array.prototype.slice.call(document.querySelectorAll('[data-touch]'))
      };
      current = new Game(canvas, ui);
    });
  }

  return {
    STATE: STATE,
    STATS_KEY: STATS_KEY,
    STEP_MS: STEP_MS,
    Game: Game,
    SessionFSM: SessionFSM,
    FixedClock: FixedClock,
    StatsStore: StatsStore,
    defaultStats: defaultStats,
    sanitizeStats: sanitizeStats,
    overlayChain: overlayChain,
    nextFocusIndex: nextFocusIndex,
    getCurrent: function () { return current; }
  };
});
