/**
 * Chrono Heist - Multi-Timeline Self-Coop Platformer with Ghost Clone Recording
 * Fixed-timestep (60Hz) AABB platformer, coyote time, jump buffering, and ghost playback.
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ChronoHeist = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var GRAVITY = 1100;
  var MOVE_SPEED = 210;
  var JUMP_FORCE = -460;
  var COYOTE_TIME = 0.1;
  var JUMP_BUFFER = 0.12;

  function checkAABB(b1, b2) {
    return (
      b1.x < b2.x + b2.w &&
      b1.x + b1.w > b2.x &&
      b1.y < b2.y + b2.h &&
      b1.y + b1.h > b2.y
    );
  }

  function resolveAABBCollision(actor, solid) {
    // Determine penetration vector
    var dx = (actor.x + actor.w / 2) - (solid.x + solid.w / 2);
    var dy = (actor.y + actor.h / 2) - (solid.y + solid.h / 2);
    var halfW = (actor.w + solid.w) / 2;
    var halfH = (actor.h + solid.h) / 2;

    var ox = halfW - Math.abs(dx);
    var oy = halfH - Math.abs(dy);

    if (ox > 0 && oy > 0) {
      if (ox < oy) {
        if (dx > 0) {
          actor.x += ox;
          actor.vx = Math.max(0, actor.vx);
        } else {
          actor.x -= ox;
          actor.vx = Math.min(0, actor.vx);
        }
      } else {
        if (dy > 0) {
          actor.y += oy;
          actor.vy = Math.max(0, actor.vy);
        } else {
          actor.y -= oy;
          actor.vy = 0;
          actor.grounded = true;
        }
      }
      return true;
    }
    return false;
  }

  // 8 Curated Multi-Clone Infiltration Stages
  var STAGES = [
    {
      id: 1,
      name: 'Single Lever Door',
      loopDuration: 12.0,
      spawn: { x: 60, y: 440 },
      vault: { x: 800, y: 440, w: 30, h: 40 },
      solids: [
        { x: 0, y: 480, w: 880, h: 40 },
        { x: 0, y: 0, w: 20, h: 520 },
        { x: 860, y: 0, w: 20, h: 520 }
      ],
      switches: [
        { id: 's1', x: 380, y: 470, w: 40, h: 10, pressed: false }
      ],
      gates: [
        { id: 'g1', switchId: 's1', x: 620, y: 360, w: 16, h: 120, open: false }
      ]
    },
    {
      id: 2,
      name: 'Double Gate Sync',
      loopDuration: 14.0,
      spawn: { x: 60, y: 440 },
      vault: { x: 810, y: 440, w: 30, h: 40 },
      solids: [
        { x: 0, y: 480, w: 880, h: 40 },
        { x: 0, y: 0, w: 20, h: 520 },
        { x: 860, y: 0, w: 20, h: 520 }
      ],
      switches: [
        { id: 's1', x: 260, y: 470, w: 40, h: 10, pressed: false },
        { id: 's2', x: 520, y: 470, w: 40, h: 10, pressed: false }
      ],
      gates: [
        { id: 'g1', switchId: 's1', x: 400, y: 360, w: 16, h: 120, open: false },
        { id: 'g2', switchId: 's2', x: 700, y: 360, w: 16, h: 120, open: false }
      ]
    },
    {
      id: 3,
      name: 'Living Stepping Stone',
      loopDuration: 12.0,
      spawn: { x: 60, y: 440 },
      vault: { x: 780, y: 160, w: 30, h: 40 },
      solids: [
        { x: 0, y: 480, w: 880, h: 40 },
        { x: 0, y: 0, w: 20, h: 520 },
        { x: 860, y: 0, w: 20, h: 520 },
        { x: 650, y: 200, w: 200, h: 20 } // High vault ledge (too high for 1 jump)
      ],
      switches: [
        { id: 's1', x: 700, y: 190, w: 40, h: 10, pressed: false }
      ],
      gates: [
        { id: 'g1', switchId: 's1', x: 750, y: 100, w: 16, h: 100, open: false }
      ]
    },
    {
      id: 4,
      name: 'Elevated Pressure Grid',
      loopDuration: 15.0,
      spawn: { x: 50, y: 440 },
      vault: { x: 800, y: 440, w: 30, h: 40 },
      solids: [
        { x: 0, y: 480, w: 880, h: 40 },
        { x: 0, y: 0, w: 20, h: 520 },
        { x: 860, y: 0, w: 20, h: 520 },
        { x: 200, y: 340, w: 140, h: 20 },
        { x: 420, y: 240, w: 140, h: 20 }
      ],
      switches: [
        { id: 's1', x: 250, y: 330, w: 40, h: 10, pressed: false },
        { id: 's2', x: 470, y: 230, w: 40, h: 10, pressed: false }
      ],
      gates: [
        { id: 'g1', switchId: 's1', x: 380, y: 360, w: 16, h: 120, open: false },
        { id: 'g2', switchId: 's2', x: 640, y: 360, w: 16, h: 120, open: false }
      ]
    },
    {
      id: 5,
      name: 'Chasm Crossing',
      loopDuration: 14.0,
      spawn: { x: 60, y: 440 },
      vault: { x: 800, y: 440, w: 30, h: 40 },
      solids: [
        { x: 0, y: 480, w: 300, h: 40 },
        { x: 580, y: 480, w: 300, h: 40 },
        { x: 0, y: 0, w: 20, h: 520 },
        { x: 860, y: 0, w: 20, h: 520 },
        { x: 400, y: 360, w: 80, h: 20 }
      ],
      switches: [
        { id: 's1', x: 420, y: 350, w: 40, h: 10, pressed: false }
      ],
      gates: [
        { id: 'g1', switchId: 's1', x: 700, y: 360, w: 16, h: 120, open: false }
      ]
    },
    {
      id: 6,
      name: 'Twin Tier Relay',
      loopDuration: 16.0,
      spawn: { x: 50, y: 440 },
      vault: { x: 800, y: 160, w: 30, h: 40 },
      solids: [
        { x: 0, y: 480, w: 880, h: 40 },
        { x: 0, y: 0, w: 20, h: 520 },
        { x: 860, y: 0, w: 20, h: 520 },
        { x: 0, y: 280, w: 600, h: 20 },
        { x: 680, y: 200, w: 180, h: 20 }
      ],
      switches: [
        { id: 's1', x: 150, y: 270, w: 40, h: 10, pressed: false },
        { id: 's2', x: 480, y: 270, w: 40, h: 10, pressed: false }
      ],
      gates: [
        { id: 'g1', switchId: 's1', x: 300, y: 180, w: 16, h: 100, open: false },
        { id: 'g2', switchId: 's2', x: 620, y: 100, w: 16, h: 100, open: false }
      ]
    },
    {
      id: 7,
      name: 'Triple Cascade Sequence',
      loopDuration: 18.0,
      spawn: { x: 60, y: 440 },
      vault: { x: 810, y: 440, w: 30, h: 40 },
      solids: [
        { x: 0, y: 480, w: 880, h: 40 },
        { x: 0, y: 0, w: 20, h: 520 },
        { x: 860, y: 0, w: 20, h: 520 },
        { x: 160, y: 350, w: 100, h: 20 },
        { x: 380, y: 250, w: 100, h: 20 }
      ],
      switches: [
        { id: 's1', x: 190, y: 340, w: 40, h: 10, pressed: false },
        { id: 's2', x: 410, y: 240, w: 40, h: 10, pressed: false },
        { id: 's3', x: 550, y: 470, w: 40, h: 10, pressed: false }
      ],
      gates: [
        { id: 'g1', switchId: 's1', x: 320, y: 360, w: 16, h: 120, open: false },
        { id: 'g2', switchId: 's2', x: 500, y: 360, w: 16, h: 120, open: false },
        { id: 'g3', switchId: 's3', x: 720, y: 360, w: 16, h: 120, open: false }
      ]
    },
    {
      id: 8,
      name: 'The Chrono Vault Core',
      loopDuration: 20.0,
      spawn: { x: 50, y: 440 },
      vault: { x: 800, y: 80, w: 30, h: 40 },
      solids: [
        { x: 0, y: 480, w: 880, h: 40 },
        { x: 0, y: 0, w: 20, h: 520 },
        { x: 860, y: 0, w: 20, h: 520 },
        { x: 200, y: 380, w: 200, h: 20 },
        { x: 480, y: 260, w: 200, h: 20 },
        { x: 720, y: 120, w: 140, h: 20 }
      ],
      switches: [
        { id: 's1', x: 260, y: 370, w: 40, h: 10, pressed: false },
        { id: 's2', x: 540, y: 250, w: 40, h: 10, pressed: false }
      ],
      gates: [
        { id: 'g1', switchId: 's1', x: 440, y: 280, w: 16, h: 100, open: false },
        { id: 'g2', switchId: 's2', x: 700, y: 140, w: 16, h: 120, open: false }
      ]
    }
  ];


  // ---------------------------------------------------------------------
  // Session layer: state machine, fixed clock, safe stats store, focus helpers
  // ---------------------------------------------------------------------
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
  var STATS_KEY = 'chrono-heist-stats-v1';
  var STATS_VERSION = 1;
  var FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
  var GAME_CODES = ['KeyA', 'KeyD', 'KeyW', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'Space'];

  function noop() {}

  /**
   * Session finite-state machine: START, PLAYING, PAUSED, HELP_MODAL, GAME_OVER.
   * HELP_MODAL remembers the state it was opened from in `returnTo`.
   */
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

  SessionFSM.prototype.isFrozenPlay = function () {
    if (this.state === STATE.PAUSED) return true;
    return this.state === STATE.HELP && (this.returnTo === STATE.PLAYING || this.returnTo === STATE.PAUSED);
  };

  /** Which overlays are stacked (bottom to top) for a session state. */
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

  /**
   * Fixed-step accumulator. Only advances while running, and forgets the
   * previous timestamp whenever it is not, so resuming never jumps time.
   */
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

  // Versioned personal stats ---------------------------------------------
  function defaultStats() {
    var stars = [];
    for (var i = 0; i < STAGES.length; i++) stars.push(0);
    return {
      v: STATS_VERSION,
      bestStage: 0,
      bestStreak: 0,
      bestScore: 0,
      runsCompleted: 0,
      stars: stars,
      audio: { muted: false, volume: 1 }
    };
  }

  function clampInt(value, min, max, fallback) {
    var n = Number(value);
    if (typeof value === 'boolean' || value === null || !isFinite(n)) return fallback;
    n = Math.floor(n);
    return Math.min(max, Math.max(min, n));
  }

  /** Returns a clean stats object, or null when the payload cannot be trusted. */
  function sanitizeStats(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    if (raw.v !== STATS_VERSION) return null;
    var out = defaultStats();
    var total = 0;
    for (var i = 0; i < out.stars.length; i++) {
      var s = Array.isArray(raw.stars) ? clampInt(raw.stars[i], 0, 3, 0) : 0;
      out.stars[i] = s;
      total += s;
    }
    out.bestScore = total;
    out.bestStage = clampInt(raw.bestStage, 0, STAGES.length, 0);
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
    if (clean) {
      this.stats = clean;
    } else {
      this.recovered = true;
    }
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

  StatsStore.prototype.recordClear = function (stageIndex, starCount, streak) {
    var st = this.stats;
    if (stageIndex >= 0 && stageIndex < st.stars.length) {
      st.stars[stageIndex] = Math.max(st.stars[stageIndex], clampInt(starCount, 0, 3, 0));
    }
    var total = 0;
    for (var i = 0; i < st.stars.length; i++) total += st.stars[i];
    st.bestScore = total;
    st.bestStage = Math.max(st.bestStage, stageIndex + 1);
    st.bestStreak = Math.max(st.bestStreak, clampInt(streak, 0, 1000000, 0));
    st.runsCompleted = Math.min(1000000, st.runsCompleted + 1);
    return this.save();
  };

  StatsStore.prototype.setAudio = function (muted, volume) {
    this.stats.audio.muted = !!muted;
    this.stats.audio.volume = Math.min(1, Math.max(0, Number(volume) || 0));
    return this.save();
  };

  StatsStore.prototype.writeLegacy = function (stageNumber, label) {
    if (!this.storage) return;
    try {
      this.storage.setItem('chrono-stage-' + stageNumber, label);
    } catch (e) {}
  };

  // ---------------------------------------------------------------------
  // Game
  // ---------------------------------------------------------------------
  function Game(canvas, hud, env) {
    env = env || {};
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.hud = hud || {};
    this.win = typeof window !== 'undefined' ? window : null;
    this.doc = typeof document !== 'undefined' ? document : null;
    this.stageIndex = 0;

    this.player = {
      x: 0,
      y: 0,
      w: 20,
      h: 30,
      vx: 0,
      vy: 0,
      grounded: false,
      coyoteTimer: 0,
      jumpBufferTimer: 0
    };

    this.clones = []; // Max 2 recorded clone timelines
    this.currentRecording = [];
    this.frameIndex = 0;
    this.loopFrames = 600; // 10s at 60Hz
    this.stageTime = 0;
    this.keys = {};
    this.touch = { left: false, right: false, jump: false };
    this.streak = 0;

    this.fsm = new SessionFSM(STATE.START);
    this.clock = new FixedClock(STEP_MS, MAX_STEPS_PER_TICK);
    this.store = new StatsStore(env.storage !== undefined ? env.storage : getStorage());
    this.store.load();

    this.muted = this.store.stats.audio.muted;
    this.volume = this.store.stats.audio.volume;
    this.soundEnabled = !this.muted;
    this.audioCtx = null;
    this.voices = [];

    this.overlayStack = [];
    this.hubPaused = false;
    this.cleanups = [];
    this.rafId = 0;
    this.destroyed = false;

    var self = this;
    this.fsm.on(function (to, from, reason) { self.onStateChange(to, from, reason); });

    this.loadStage(0);
    this.bindEvents();
    this.render();
  }

  Game.prototype.listen = function (target, type, fn, opts) {
    if (!target || !target.addEventListener) return;
    target.addEventListener(type, fn, opts);
    this.cleanups.push(function () { target.removeEventListener(type, fn, opts); });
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

  Game.prototype.playTone = function (freq, type, duration) {
    if (!this.soundEnabled || this.volume <= 0 || this.destroyed) return;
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
      gain.gain.setValueAtTime(0.08 * this.volume, ctx.currentTime);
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

  Game.prototype.setMuted = function (muted) {
    this.muted = !!muted;
    this.soundEnabled = !this.muted;
    if (this.muted) this.stopVoices();
    this.store.setAudio(this.muted, this.volume);
    this.render();
  };

  Game.prototype.setVolume = function (volume) {
    var v = Number(volume);
    if (!isFinite(v)) return;
    this.volume = Math.min(1, Math.max(0, v));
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

  Game.prototype.clearInput = function () {
    this.keys = {};
    this.touch.left = false;
    this.touch.right = false;
    this.touch.jump = false;
    this.player.jumpBufferTimer = 0;
  };

  Game.prototype.onStateChange = function (to, from) {
    // Freeze every clock: the accumulator and last timestamp restart on resume.
    this.clock.reset();
    this.clearInput();

    if (to === STATE.PAUSED || to === STATE.HELP) {
      this.suspendAudio();
    } else {
      this.resumeAudio();
    }

    var frozen = this.fsm.isFrozenPlay();
    if (frozen !== this.hubPaused) {
      this.hubPaused = frozen;
      this.postHub({ type: frozen ? 'ARCADEVERSE_GAME_PAUSED' : 'ARCADEVERSE_GAME_RESUMED' });
    }

    this.render();
    var notes = {};
    notes[STATE.PLAYING] = from === STATE.START ? 'Heist started.' : 'Game running.';
    notes[STATE.PAUSED] = 'Game paused. Timelines frozen.';
    notes[STATE.HELP] = 'How to play opened.';
    notes[STATE.OVER] = 'Vault unlocked. Stage complete.';
    notes[STATE.START] = 'Ready to start.';
    this.announce(notes[to]);
  };

  Game.prototype.announce = function (message) {
    if (this.hud.status && message) this.hud.status.textContent = message;
  };

  // Stage control ------------------------------------------------------
  Game.prototype.loadStage = function (idx) {
    this.stageIndex = idx;
    var stage = STAGES[idx];
    this.loopFrames = Math.round(stage.loopDuration * 60);

    this.player.x = stage.spawn.x;
    this.player.y = stage.spawn.y;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.grounded = false;
    this.player.coyoteTimer = 0;
    this.player.jumpBufferTimer = 0;

    this.clones = [];
    this.currentRecording = [];
    this.frameIndex = 0;
    this.stageTime = 0;

    this.solids = JSON.parse(JSON.stringify(stage.solids));
    this.switches = JSON.parse(JSON.stringify(stage.switches));
    this.gates = JSON.parse(JSON.stringify(stage.gates));
    this.vault = JSON.parse(JSON.stringify(stage.vault));

    this.updateHud();
  };

  /** Instant clean restart of the current stage: drops clones, tones, input, clock. */
  Game.prototype.restartStage = function () {
    return this.goToStage(this.stageIndex, false);
  };

  Game.prototype.goToStage = function (idx, keepStreak) {
    this.stopVoices();
    this.clearInput();
    this.clock.reset();
    if (!keepStreak) this.streak = 0;
    this.loadStage(((idx % STAGES.length) + STAGES.length) % STAGES.length);
    this.fsm.go(STATE.PLAYING, 'restart');
    this.render();
    return true;
  };

  Game.prototype.requestRewind = function () {
    if (this.fsm.state !== STATE.PLAYING) return false;
    this.rewindAndRecordClone();
    return true;
  };

  Game.prototype.rewindAndRecordClone = function () {
    if (this.currentRecording.length > 30) {
      if (this.clones.length >= 2) {
        this.clones.shift(); // Evict oldest clone
      }
      this.clones.push(this.currentRecording);
      this.playTone(400, 'square', 0.2);
    }

    // Reset loop
    var stage = STAGES[this.stageIndex];
    this.player.x = stage.spawn.x;
    this.player.y = stage.spawn.y;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.grounded = false;

    this.currentRecording = [];
    this.frameIndex = 0;
    this.stageTime = 0;

    this.updateHud();
  };

  Game.prototype.updateHud = function () {
    var h = this.hud;
    if (h.level) h.level.textContent = (this.stageIndex + 1) + '/' + STAGES.length;

    var timeLeft = Math.max(0, (this.loopFrames - this.frameIndex) / 60);
    if (h.time) h.time.textContent = timeLeft.toFixed(1) + 's';

    if (h.progress) {
      h.progress.style.width = ((this.frameIndex / this.loopFrames) * 100) + '%';
    }

    // Slot badges
    if (h.slot0) h.slot0.textContent = 'Active: Live';
    var slots = [h.slot1, h.slot2];
    var names = ['Timeline A', 'Timeline B'];
    for (var i = 0; i < slots.length; i++) {
      if (!slots[i]) continue;
      if (this.clones[i]) {
        slots[i].className = 'slot-badge';
        slots[i].textContent = names[i] + ': Active';
      } else {
        slots[i].className = 'slot-badge empty';
        slots[i].textContent = names[i] + ': Empty';
      }
    }

    if (h.pills) {
      for (var p = 0; p < h.pills.length; p++) {
        h.pills[p].classList.toggle('active', p === this.stageIndex);
      }
    }
  };

  // Simulation ---------------------------------------------------------
  /** Advance the simulation for a rAF timestamp. Returns the fixed steps run. */
  Game.prototype.tick = function (ts) {
    if (this.destroyed) return 0;
    var steps = this.clock.advance(ts, this.fsm.state === STATE.PLAYING);
    var done = 0;
    for (var i = 0; i < steps; i++) {
      this.stepFixedTimestep();
      done++;
      if (this.fsm.state !== STATE.PLAYING) break;
    }
    return done;
  };

  Game.prototype.isHeld = function (a, b, c) {
    return !!(this.keys[a] || (b && this.keys[b]) || (c && this.keys[c]));
  };

  Game.prototype.stepFixedTimestep = function () {
    var dt = 1 / 60; // Strict deterministic 60Hz physics
    this.stageTime += dt;
    this.frameIndex++;

    // Record snapshot of live player
    this.currentRecording.push({
      x: this.player.x,
      y: this.player.y,
      vx: this.player.vx,
      vy: this.player.vy,
      w: this.player.w,
      h: this.player.h
    });

    // Auto-loop when timer expires
    if (this.frameIndex >= this.loopFrames) {
      this.rewindAndRecordClone();
      return;
    }

    // Jump Buffering and Coyote Time
    if (this.player.grounded) {
      this.player.coyoteTimer = COYOTE_TIME;
    } else {
      this.player.coyoteTimer -= dt;
    }

    if (this.isHeld('KeyW', 'ArrowUp', 'Space') || this.touch.jump) {
      this.player.jumpBufferTimer = JUMP_BUFFER;
    } else {
      this.player.jumpBufferTimer -= dt;
    }

    if (this.player.jumpBufferTimer > 0 && this.player.coyoteTimer > 0) {
      this.player.vy = JUMP_FORCE;
      this.player.jumpBufferTimer = 0;
      this.player.coyoteTimer = 0;
      this.player.grounded = false;
      this.playTone(520, 'sine', 0.1);
    }

    // Horizontal Movement
    var moveDir = 0;
    if (this.isHeld('KeyA', 'ArrowLeft') || this.touch.left) moveDir -= 1;
    if (this.isHeld('KeyD', 'ArrowRight') || this.touch.right) moveDir += 1;

    this.player.vx = moveDir * MOVE_SPEED;
    this.player.vy += GRAVITY * dt;

    // Move player
    this.player.x += this.player.vx * dt;
    this.player.grounded = false;

    // Solid collisions with environment & closed gates
    var activeSolids = this.solids.slice();
    for (var g = 0; g < this.gates.length; g++) {
      if (!this.gates[g].open) {
        activeSolids.push(this.gates[g]);
      }
    }

    for (var s = 0; s < activeSolids.length; s++) {
      resolveAABBCollision(this.player, activeSolids[s]);
    }

    this.player.y += this.player.vy * dt;
    for (var s2 = 0; s2 < activeSolids.length; s2++) {
      resolveAABBCollision(this.player, activeSolids[s2]);
    }

    // Clones act as solid jump platforms for live player!
    for (var c = 0; c < this.clones.length; c++) {
      var cloneFrames = this.clones[c];
      var cFrame = cloneFrames[Math.min(this.frameIndex, cloneFrames.length - 1)];
      if (cFrame) {
        resolveAABBCollision(this.player, cFrame);
      }
    }

    // Pressure plate activation (player or any ghost clone can trigger!)
    for (var sw = 0; sw < this.switches.length; sw++) {
      var swObj = this.switches[sw];
      var isDepressed = checkAABB(this.player, swObj);

      if (!isDepressed) {
        for (var ci = 0; ci < this.clones.length; ci++) {
          var cSnap = this.clones[ci][Math.min(this.frameIndex, this.clones[ci].length - 1)];
          if (cSnap && checkAABB(cSnap, swObj)) {
            isDepressed = true;
            break;
          }
        }
      }

      swObj.pressed = isDepressed;
    }

    // Open gates connected to active switches
    for (var gi = 0; gi < this.gates.length; gi++) {
      var gate = this.gates[gi];
      var matchingSwitch = this.switches.find(function (swItem) { return swItem.id === gate.switchId; });
      gate.open = matchingSwitch ? matchingSwitch.pressed : false;
    }

    // Check Vault Win Condition
    if (checkAABB(this.player, this.vault)) {
      this.handleStageWin();
    }

    this.updateHud();
  };

  Game.prototype.handleStageWin = function () {
    if (this.fsm.state !== STATE.PLAYING) return;
    this.playTone(880, 'triangle', 0.35);
    var stars = '3 Stars (Flawless)';
    var starCount = 3;
    if (this.clones.length > 1) {
      stars = '2 Stars (Tactical)';
      starCount = 2;
    }

    this.streak++;
    this.store.writeLegacy(this.stageIndex + 1, stars);
    this.store.recordClear(this.stageIndex, starCount, this.streak);

    if (this.hud.modalStars) this.hud.modalStars.textContent = stars;
    this.postHub({ type: 'ARCADEVERSE_GAME_SCORE', score: this.store.stats.bestScore });
    this.fsm.go(STATE.OVER, 'vault');
  };

  // Rendering ----------------------------------------------------------
  Game.prototype.draw = function () {
    var ctx = this.ctx;
    var w = this.canvas.width;
    var h = this.canvas.height;

    ctx.fillStyle = '#020408';
    ctx.fillRect(0, 0, w, h);

    // Grid lines
    ctx.strokeStyle = '#0a101d';
    ctx.lineWidth = 1;
    for (var gx = 0; gx < w; gx += 40) {
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, h);
      ctx.stroke();
    }
    for (var gy = 0; gy < h; gy += 40) {
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(w, gy);
      ctx.stroke();
    }

    // Solids
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2;
    for (var s = 0; s < this.solids.length; s++) {
      var solid = this.solids[s];
      ctx.fillRect(solid.x, solid.y, solid.w, solid.h);
      ctx.strokeRect(solid.x, solid.y, solid.w, solid.h);
    }

    // Pressure Switches
    for (var sw = 0; sw < this.switches.length; sw++) {
      var swPlate = this.switches[sw];
      ctx.fillStyle = swPlate.pressed ? '#10b981' : '#f59e0b';
      ctx.fillRect(swPlate.x, swPlate.y + (swPlate.pressed ? 5 : 0), swPlate.w, swPlate.h - (swPlate.pressed ? 5 : 0));
    }

    // Laser Gates
    for (var g = 0; g < this.gates.length; g++) {
      var gate = this.gates[g];
      if (!gate.open) {
        ctx.fillStyle = '#ef4444';
        ctx.shadowColor = '#ef4444';
        ctx.shadowBlur = 10;
        ctx.fillRect(gate.x, gate.y, gate.w, gate.h);
        ctx.shadowBlur = 0;
      } else {
        // Open gate faint outline
        ctx.strokeStyle = 'rgba(239, 68, 68, 0.2)';
        ctx.strokeRect(gate.x, gate.y, gate.w, gate.h);
      }
    }

    // Exit Vault
    ctx.fillStyle = '#22d3ee';
    ctx.shadowColor = '#22d3ee';
    ctx.shadowBlur = 12;
    ctx.fillRect(this.vault.x, this.vault.y, this.vault.w, this.vault.h);
    ctx.shadowBlur = 0;

    // Draw Ghost Clones
    var cloneColors = ['rgba(147, 51, 234, 0.65)', 'rgba(59, 130, 246, 0.65)'];
    for (var c = 0; c < this.clones.length; c++) {
      var cRecord = this.clones[c];
      var frame = cRecord[Math.min(this.frameIndex, cRecord.length - 1)];
      if (frame) {
        ctx.fillStyle = cloneColors[c % cloneColors.length];
        ctx.fillRect(frame.x, frame.y, frame.w, frame.h);

        // Holographic scanline
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(frame.x, frame.y + 10);
        ctx.lineTo(frame.x + frame.w, frame.y + 10);
        ctx.stroke();
      }
    }

    // Live Player
    ctx.fillStyle = '#22d3ee';
    ctx.shadowColor = '#22d3ee';
    ctx.shadowBlur = 10;
    ctx.fillRect(this.player.x, this.player.y, this.player.w, this.player.h);
    ctx.shadowBlur = 0;

    // Visor eye
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(this.player.x + 10, this.player.y + 6, 8, 4);
  };

  Game.prototype.statsLine = function () {
    var st = this.store.stats;
    var line = 'Best stage ' + st.bestStage + '/' + STAGES.length +
      '  |  Stars ' + st.bestScore + '/' + (STAGES.length * 3) +
      '  |  Best streak ' + st.bestStreak +
      '  |  Runs ' + st.runsCompleted;
    if (!this.store.persistent) line += '  |  Progress not saved';
    return line;
  };

  Game.prototype.render = function () {
    var h = this.hud;
    var fsm = this.fsm;
    if (!this.doc || this.destroyed) return;

    var labels = {};
    labels[STATE.START] = 'STANDBY';
    labels[STATE.PLAYING] = 'LIVE';
    labels[STATE.PAUSED] = 'FROZEN';
    labels[STATE.HELP] = fsm.isFrozenPlay() ? 'FROZEN' : 'STANDBY';
    labels[STATE.OVER] = 'SEALED';
    if (h.timeline) h.timeline.textContent = labels[fsm.state];

    if (h.btnPause) {
      var paused = fsm.state === STATE.PAUSED;
      h.btnPause.setAttribute('aria-pressed', paused ? 'true' : 'false');
      if (h.btnPauseLabel) h.btnPauseLabel.textContent = paused ? 'Resume' : 'Pause';
    }
    if (h.btnSound) {
      h.btnSound.setAttribute('aria-pressed', this.muted ? 'true' : 'false');
      if (h.btnSoundLabel) h.btnSoundLabel.textContent = this.muted ? 'Sound off' : 'Sound on';
    }
    if (h.btnPauseSound) h.btnPauseSound.textContent = this.muted ? 'Sound: off' : 'Sound: on';

    var helpStart = fsm.state === STATE.START || (fsm.state === STATE.HELP && fsm.returnTo === STATE.START);
    if (h.helpPrimary) h.helpPrimary.textContent = helpStart ? 'Start Heist' : 'Back to game';
    if (h.helpStats) h.helpStats.textContent = this.statsLine();
    if (h.modalStats) h.modalStats.textContent = this.statsLine();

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
    var h = this.hud;
    var els = h.overlays;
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

    // Everything behind an open overlay is inert (no keyboard, pointer or AT access).
    var chrome = h.chrome || [];
    for (var k = 0; k < chrome.length; k++) {
      if (stack.length) chrome[k].setAttribute('inert', '');
      else chrome[k].removeAttribute('inert');
    }

    if (pushed && topName) {
      var top = els[topName];
      var auto = top && top.querySelector('[data-autofocus]');
      this.focusSafe(auto);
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
    if (!stack.length || !this.hud.overlays) return;
    var top = this.hud.overlays[stack[stack.length - 1].name];
    if (!top) return;
    var nodes = top.querySelectorAll(FOCUSABLE);
    var list = [];
    for (var i = 0; i < nodes.length; i++) {
      if (!nodes[i].disabled) list.push(nodes[i]);
    }
    if (!list.length) {
      e.preventDefault();
      return;
    }
    var at = list.indexOf(this.doc.activeElement);
    var idx = nextFocusIndex(list.length, at, e.shiftKey);
    e.preventDefault();
    list[idx].focus();
  };

  Game.prototype.lightLegend = function (code, on) {
    var rows = this.hud.legendRows;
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
    var tag = e.target && e.target.tagName ? e.target.tagName.toLowerCase() : '';
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;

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
      return;
    }
    if (code === 'KeyH' || (code === 'Slash' && e.shiftKey)) {
      e.preventDefault();
      if (st === STATE.HELP) this.closeHelp();
      else this.openHelp();
      return;
    }
    if (code === 'KeyM') {
      this.setMuted(!this.muted);
      return;
    }
    if (code === 'KeyR' && e.shiftKey) {
      if (st === STATE.PLAYING || st === STATE.PAUSED || st === STATE.OVER) {
        e.preventDefault();
        this.restartStage();
      }
      return;
    }

    if (st !== STATE.PLAYING) return;
    if (code === 'KeyR') {
      this.requestRewind();
      return;
    }
    if (GAME_CODES.indexOf(code) !== -1) {
      e.preventDefault();
      this.keys[code] = true;
    }
  };

  Game.prototype.onKeyUp = function (e) {
    this.keys[e.code] = false;
    this.lightLegend(e.code, false);
  };

  Game.prototype.autoPause = function (reason) {
    this.pause(reason);
  };

  Game.prototype.bindTouch = function () {
    var self = this;
    var pad = this.hud.touchButtons || [];
    pad.forEach(function (btn) {
      var key = btn.getAttribute('data-touch');
      function release() { if (key !== 'rewind') self.touch[key] = false; }
      self.listen(btn, 'pointerdown', function (e) {
        e.preventDefault();
        if (self.fsm.state !== STATE.PLAYING) return;
        if (key === 'rewind') {
          self.requestRewind();
        } else {
          self.touch[key] = true;
          try { btn.setPointerCapture(e.pointerId); } catch (_) {}
        }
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
    var h = this.hud;
    if (!win || !doc) return;

    this.listen(win, 'keydown', function (e) { self.onKeyDown(e); });
    this.listen(win, 'keyup', function (e) { self.onKeyUp(e); });
    this.listen(win, 'message', function (e) { self.onMessage(e); });
    this.listen(win, 'blur', function () { self.autoPause('blur'); });
    this.listen(doc, 'visibilitychange', function () {
      if (doc.hidden) self.autoPause('hidden');
    });
    // Pointer-driven loss of the tab/frame (e.g. hub overlay opened) also freezes play.
    this.listen(win, 'pagehide', function () { self.autoPause('pagehide'); });

    function click(el, fn) { self.listen(el, 'click', fn); }

    click(h.btnRewind, function () { self.requestRewind(); });
    click(h.btnReset, function () { self.restartStage(); });
    click(h.btnNext, function () { self.goToStage(self.stageIndex + 1, true); });
    click(h.btnRetry, function () { self.restartStage(); });
    click(h.btnPause, function () { self.togglePause(); });
    click(h.btnHelp, function () { self.openHelp(); });
    click(h.btnSound, function () { self.setMuted(!self.muted); });
    click(h.btnResume, function () { self.resume(); });
    click(h.btnPauseHelp, function () { self.openHelp(); });
    click(h.btnPauseRestart, function () { self.restartStage(); });
    click(h.btnPauseSound, function () { self.setMuted(!self.muted); });
    click(h.helpPrimary, function () {
      if (self.fsm.state === STATE.START || self.fsm.returnTo === STATE.START) self.beginSession();
      else self.closeHelp();
    });

    // Render stage pills
    var pillsBar = h.pillsBar;
    if (pillsBar) {
      pillsBar.innerHTML = '';
      h.pills = [];
      STAGES.forEach(function (stg, idx) {
        var pill = doc.createElement('button');
        pill.type = 'button';
        pill.className = 'level-pill' + (idx === self.stageIndex ? ' active' : '');
        pill.textContent = 'Stage ' + (idx + 1);
        self.listen(pill, 'click', function () { self.goToStage(idx, false); });
        pillsBar.appendChild(pill);
        h.pills.push(pill);
      });
    }

    this.bindTouch();

    // Ask the hub for its mute / master-volume state.
    this.postHub({ type: 'ARCADEVERSE_REQUEST_AUDIO_CONFIG' });
    this.updateHud();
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

  /** Release every handle: frame loop, listeners, oscillators and the AudioContext. */
  Game.prototype.destroy = function () {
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
    this.clearInput();
    this.clock.reset();
    this.clones = [];
    this.currentRecording = [];
    this.overlayStack = [];
    this.fsm.listeners = [];
    var chrome = this.hud.chrome || [];
    for (var k = 0; k < chrome.length; k++) chrome[k].removeAttribute('inert');
  };

  // Browser bootstrapper
  var current = null;
  if (typeof document !== 'undefined') {
    document.addEventListener('DOMContentLoaded', function () {
      var canvas = document.getElementById('game-canvas');
      if (canvas) {
        var byId = function (id) { return document.getElementById(id); };
        var hud = {
          level: byId('hud-level'),
          time: byId('hud-time'),
          timeline: byId('hud-timeline'),
          progress: byId('loop-progress'),
          slot0: byId('slot-0'),
          slot1: byId('slot-1'),
          slot2: byId('slot-2'),
          pillsBar: byId('level-pills'),
          status: byId('sr-status'),
          btnRewind: byId('btn-rewind'),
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
          helpPrimary: byId('btn-help-primary'),
          helpStats: byId('help-stats'),
          modalStats: byId('modal-stats'),
          modalStars: byId('modal-stars'),
          btnNext: byId('btn-next'),
          btnRetry: byId('btn-retry'),
          overlays: {
            help: byId('overlay-help'),
            pause: byId('overlay-pause'),
            over: byId('modal-overlay')
          },
          chrome: Array.prototype.slice.call(document.querySelectorAll('[data-chrome]')),
          legendRows: Array.prototype.slice.call(document.querySelectorAll('[data-codes]')),
          touchButtons: Array.prototype.slice.call(document.querySelectorAll('[data-touch]'))
        };
        current = new Game(canvas, hud);
      }
    });
  }

  return {
    checkAABB: checkAABB,
    resolveAABBCollision: resolveAABBCollision,
    STAGES: STAGES,
    Game: Game,
    SessionFSM: SessionFSM,
    FixedClock: FixedClock,
    StatsStore: StatsStore,
    STATE: STATE,
    STATS_KEY: STATS_KEY,
    STEP_MS: STEP_MS,
    defaultStats: defaultStats,
    sanitizeStats: sanitizeStats,
    overlayChain: overlayChain,
    nextFocusIndex: nextFocusIndex,
    getCurrent: function () { return current; }
  };
});
