(() => {
  'use strict';

  /* ------------------------------------------------------------------
   * Pure core: session state machine, simulation clock, sim-time timers,
   * particle pool, winding rules, hub audio parsing and versioned stats.
   * Nothing in this block touches the DOM, so it can be unit tested.
   * ------------------------------------------------------------------ */

  const W = 900;
  const H = 460;
  const LEFT_X = 180;
  const RIGHT_X = W - 180;
  const STAGES = 10;
  const LAYERS_PER_COIL = 4;
  const MAX_FRAME_DT = 0.05;

  const STATES = Object.freeze({
    START: 'START',
    PLAYING: 'PLAYING',
    PAUSED: 'PAUSED',
    HELP_MODAL: 'HELP_MODAL',
    GAME_OVER: 'GAME_OVER'
  });

  const TRANSITIONS = {
    START: { PLAY: 'PLAYING', HELP: 'HELP_MODAL' },
    PLAYING: { PAUSE: 'PAUSED', HELP: 'HELP_MODAL', FINISH: 'GAME_OVER', RESTART: 'PLAYING' },
    PAUSED: { RESUME: 'PLAYING', HELP: 'HELP_MODAL', RESTART: 'PLAYING' },
    HELP_MODAL: { CLOSE: null },
    GAME_OVER: { RESTART: 'PLAYING', HELP: 'HELP_MODAL' }
  };

  function createSession(onChange) {
    let state = STATES.START;
    let returnTo = STATES.START;
    let disposed = false;
    return {
      get state() { return state; },
      get isRunning() { return !disposed && state === STATES.PLAYING; },
      can(event) {
        return !disposed && Object.prototype.hasOwnProperty.call(TRANSITIONS[state], event);
      },
      send(event, detail) {
        if (!this.can(event)) return false;
        const prev = state;
        let next = TRANSITIONS[state][event];
        if (event === 'HELP') {
          // Help always freezes the run; closing it lands on a paused game, never a live one.
          returnTo = prev === STATES.PLAYING ? STATES.PAUSED : prev;
        }
        if (event === 'CLOSE') next = returnTo;
        state = next;
        if (typeof onChange === 'function') onChange(next, prev, event, detail || null);
        return true;
      },
      dispose() { disposed = true; }
    };
  }

  // Frame clock. After reset() the next tick yields zero elapsed time, so a
  // resume (or the first frame of a run) can never produce a physics jump.
  function createClock() {
    let last = null;
    let simTime = 0;
    return {
      get simTime() { return simTime; },
      reset() { last = null; },
      zero() { last = null; simTime = 0; },
      tick(now) {
        if (last === null) { last = now; return 0; }
        const dt = Math.max(0, Math.min(MAX_FRAME_DT, (now - last) / 1000));
        last = now;
        simTime += dt;
        return dt;
      }
    };
  }

  // Timers driven by simulation time: they do not advance while paused.
  function createTimers() {
    let items = [];
    let nextId = 1;
    return {
      get size() { return items.length; },
      after(seconds, fn) {
        const id = nextId++;
        items.push({ id, left: Math.max(0, seconds), fn });
        return id;
      },
      cancel(id) { items = items.filter((t) => t.id !== id); },
      tick(dt) {
        if (!items.length) return;
        const due = [];
        items.forEach((t) => { t.left -= dt; });
        items = items.filter((t) => {
          if (t.left <= 0) { due.push(t); return false; }
          return true;
        });
        due.forEach((t) => t.fn());
      },
      clear() { items = []; }
    };
  }

  // Fixed-size spark pool: no allocation while playing.
  function createParticlePool(size) {
    const pool = [];
    for (let i = 0; i < size; i++) pool.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1 });
    let seed = 7;
    function rnd() {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    return {
      pool,
      get activeCount() { return pool.reduce((n, p) => n + (p.active ? 1 : 0), 0); },
      burst(x, y, count) {
        let made = 0;
        for (let i = 0; i < pool.length && made < count; i++) {
          const p = pool[i];
          if (p.active) continue;
          const a = rnd() * Math.PI * 2;
          const v = 60 + rnd() * 160;
          p.active = true;
          p.x = x; p.y = y;
          p.vx = Math.cos(a) * v; p.vy = Math.sin(a) * v;
          p.max = p.life = 0.35 + rnd() * 0.3;
          made++;
        }
        return made;
      },
      update(dt) {
        pool.forEach((p) => {
          if (!p.active) return;
          p.life -= dt;
          if (p.life <= 0) { p.active = false; return; }
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.vy += 240 * dt;
        });
      },
      clear() { pool.forEach((p) => { p.active = false; }); }
    };
  }

  function createSim() {
    return { stage: 1, layers: 0, score: 0, guideX: LEFT_X + 10, dir: 1, streak: 0, bestStreak: 0, bestStage: 1 };
  }

  function reverseSim(sim) {
    const atRight = sim.dir === 1 && sim.guideX >= RIGHT_X - 58;
    const atLeft = sim.dir === -1 && sim.guideX <= LEFT_X + 58;
    const result = { kind: 'early', coilComplete: false, finished: false };
    if (atRight || atLeft) {
      sim.dir *= -1;
      sim.layers += 1;
      sim.score += 90 + sim.stage * 15;
      sim.streak += 1;
      sim.bestStreak = Math.max(sim.bestStreak, sim.streak);
      result.kind = 'clean';
      if (sim.layers >= LAYERS_PER_COIL) {
        sim.layers = 0;
        result.coilComplete = true;
        if (sim.stage >= STAGES) {
          result.finished = true;
        } else {
          sim.stage += 1;
          sim.bestStage = Math.max(sim.bestStage, sim.stage);
        }
      }
    } else {
      sim.dir *= -1;
      sim.score = Math.max(0, sim.score - 15);
      sim.streak = 0;
    }
    return result;
  }

  function stepSim(sim, dt, pitch) {
    const speed = 135 + pitch * 1.9 + sim.stage * 14;
    sim.guideX += sim.dir * speed * dt;
    if (sim.guideX > RIGHT_X - 10) {
      sim.guideX = RIGHT_X - 10;
      sim.dir = -1;
      sim.score = Math.max(0, sim.score - 15);
      sim.streak = 0;
      return 'pile-right';
    }
    if (sim.guideX < LEFT_X + 10) {
      sim.guideX = LEFT_X + 10;
      sim.dir = 1;
      sim.score = Math.max(0, sim.score - 15);
      sim.streak = 0;
      return 'pile-left';
    }
    return null;
  }

  // Hub audio bridge: understands the three message shapes the hub sends.
  function parseHubAudio(data) {
    if (!data || typeof data !== 'object') return null;
    let src = null;
    if (data.type === 'ARCADEVERSE_VOLUME_SYNC' || data.type === 'ARCADEVERSE_AUDIO_CONFIG') src = data;
    else if (data.type === 'AV_MUTE_CHANGE' && data.payload && typeof data.payload === 'object') src = data.payload;
    else if (data.type === 'ARCADEVERSE_SET_VOLUME') src = { volume: data.volume };
    if (!src) return null;
    const out = {};
    if (typeof src.muted === 'boolean') out.muted = src.muted;
    const vol = typeof src.volume === 'number' ? src.volume : Number.NaN;
    if (Number.isFinite(vol)) out.volume = Math.max(0, Math.min(1, vol));
    return Object.keys(out).length ? out : null;
  }

  // Versioned personal-best persistence with schema validation.
  const STORAGE_KEY = 'av_bobbin_traverser_stats';
  const SCHEMA_VERSION = 1;

  function defaultStats() {
    return { v: SCHEMA_VERSION, bestScore: 0, bestStreak: 0, bestStage: 1, runsCompleted: 0, muted: false, volume: 0.6 };
  }

  function nonNegInt(value, max, fallback) {
    return typeof value === 'number' && Number.isFinite(value) && value >= 0
      ? Math.min(max, Math.floor(value))
      : fallback;
  }

  function sanitizeStats(raw) {
    const base = defaultStats();
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base;
    if (raw.v !== SCHEMA_VERSION) return base;
    base.bestScore = nonNegInt(raw.bestScore, 1e9, 0);
    base.bestStreak = nonNegInt(raw.bestStreak, 1e6, 0);
    base.bestStage = Math.max(1, nonNegInt(raw.bestStage, STAGES, 1));
    base.runsCompleted = nonNegInt(raw.runsCompleted, 1e6, 0);
    base.muted = raw.muted === true;
    base.volume = typeof raw.volume === 'number' && Number.isFinite(raw.volume)
      ? Math.max(0, Math.min(1, raw.volume))
      : 0.6;
    return base;
  }

  function loadStats(getStorage) {
    try {
      const store = getStorage();
      const text = store && store.getItem(STORAGE_KEY);
      if (!text) return defaultStats();
      return sanitizeStats(JSON.parse(text));
    } catch (_) {
      return defaultStats();
    }
  }

  function saveStats(getStorage, stats) {
    try {
      const store = getStorage();
      if (!store) return false;
      store.setItem(STORAGE_KEY, JSON.stringify(sanitizeStats(stats)));
      return true;
    } catch (_) {
      return false;
    }
  }

  function mergeRun(stats, sim, completed) {
    const next = sanitizeStats(stats);
    next.bestScore = Math.max(next.bestScore, sim.score);
    next.bestStreak = Math.max(next.bestStreak, sim.bestStreak);
    next.bestStage = Math.max(next.bestStage, sim.bestStage);
    if (completed) next.runsCompleted = Math.min(1e6, next.runsCompleted + 1);
    return next;
  }

  const core = {
    STATES, TRANSITIONS, STORAGE_KEY, SCHEMA_VERSION, STAGES, LAYERS_PER_COIL, LEFT_X, RIGHT_X,
    createSession, createClock, createTimers, createParticlePool, createSim, reverseSim, stepSim,
    parseHubAudio, defaultStats, sanitizeStats, loadStats, saveStats, mergeRun
  };

  if (typeof document === 'undefined') {
    if (typeof module !== 'undefined' && module.exports) module.exports = core;
    return;
  }

  /* ------------------------------------------------------------------
   * Browser layer
   * ------------------------------------------------------------------ */

  const $ = (id) => document.getElementById(id);
  const canvas = $('coilCanvas');
  const ctx = canvas.getContext('2d');
  const stageEl = $('stageDisplay');
  const layerEl = $('layerDisplay');
  const scoreEl = $('scoreDisplay');
  const bestEl = $('bestDisplay');
  const statusEl = $('statusBanner');
  const pitchSlider = $('pitchSlider');
  const pitchVal = $('pitchVal');
  const flipBtn = $('flipBtn');
  const resetBtn = $('resetBtn');
  const helpBtn = $('helpBtn');
  const pauseBtn = $('pauseBtn');
  const muteBtn = $('muteBtn');
  const closeHelpBtn = $('closeHelpBtn');
  const helpModal = $('helpModal');
  const overlay = $('sessionOverlay');
  const overlayTitle = $('overlayTitle');
  const overlayText = $('overlayText');
  const overlayStats = $('overlayStats');
  const overlayPrimary = $('overlayPrimary');
  const overlayHelp = $('overlayHelp');
  const overlayRestart = $('overlayRestart');

  const reducedMotionQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  const reducedMotion = () => !!(reducedMotionQuery && reducedMotionQuery.matches);

  const ac = new AbortController();
  const on = (target, type, fn, opts) => target.addEventListener(type, fn, Object.assign({ signal: ac.signal }, opts));

  const getStorage = () => window.localStorage;
  let stats = loadStats(getStorage);
  let sim = createSim();
  const clock = createClock();
  const timers = createTimers();
  const sparks = createParticlePool(48);
  let rafId = null;
  let flash = 0;
  let shake = 0;
  let hintTimer = 0;
  let pauseReason = '';
  let overlayReturnFocus = null;
  let helpOpener = null;
  let torndown = false;

  /* ---------------- audio ---------------- */

  const audio = {
    ctx: null,
    master: null,
    muted: stats.muted,
    volume: stats.volume,
    ensure() {
      if (this.ctx || torndown) return this.ctx;
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return null;
      try {
        this.ctx = new Ctor();
        this.master = this.ctx.createGain();
        this.master.connect(this.ctx.destination);
        this.apply();
        if (!session.isRunning) this.ctx.suspend().catch(() => {});
      } catch (_) {
        this.ctx = null;
      }
      return this.ctx;
    },
    apply() {
      if (this.master) this.master.gain.value = this.muted ? 0 : this.volume;
    },
    suspend() { if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {}); },
    resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); },
    close() {
      if (this.ctx) { this.ctx.close().catch(() => {}); this.ctx = null; this.master = null; }
    },
    blip(freq, dur, type) {
      if (this.muted || !session.isRunning || !this.ensure()) return;
      try {
        const t = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const env = this.ctx.createGain();
        osc.type = type || 'triangle';
        osc.frequency.value = freq;
        env.gain.setValueAtTime(0.0001, t);
        env.gain.exponentialRampToValueAtTime(0.35, t + 0.01);
        env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        osc.connect(env);
        env.connect(this.master);
        osc.onended = () => { try { osc.disconnect(); env.disconnect(); } catch (_) {} };
        osc.start(t);
        osc.stop(t + dur + 0.02);
      } catch (_) {}
    }
  };

  function setAudioPrefs(prefs, persist) {
    if (typeof prefs.muted === 'boolean') audio.muted = prefs.muted;
    if (typeof prefs.volume === 'number') audio.volume = prefs.volume;
    audio.apply();
    renderMute();
    if (persist) {
      stats.muted = audio.muted;
      stats.volume = audio.volume;
      saveStats(getStorage, stats);
    }
  }

  function renderMute() {
    muteBtn.setAttribute('aria-pressed', audio.muted ? 'true' : 'false');
    muteBtn.querySelector('.btn-label').textContent = audio.muted ? 'Sound Off' : 'Sound On';
    muteBtn.querySelector('.mute-slash').style.display = audio.muted ? '' : 'none';
  }

  /* ---------------- hub bridge ---------------- */

  function toHub(message) {
    try {
      if (window.parent && window.parent !== window) window.parent.postMessage(message, '*');
    } catch (_) {}
  }

  /* ---------------- HUD / rendering ---------------- */

  function updateHud() {
    stageEl.textContent = `${sim.stage} / ${STAGES}`;
    layerEl.textContent = `${sim.layers} / ${LAYERS_PER_COIL}`;
    scoreEl.textContent = String(sim.score);
    bestEl.textContent = String(Math.max(stats.bestScore, sim.score));
  }

  function say(text, hold) {
    statusEl.textContent = text;
    if (hintTimer) timers.cancel(hintTimer);
    hintTimer = 0;
    if (hold) {
      hintTimer = timers.after(hold, () => {
        hintTimer = 0;
        statusEl.textContent = 'Reverse the magnet-wire guide when it hits either green bobbin flange to lay smooth layers.';
      });
    }
  }

  function render() {
    ctx.clearRect(0, 0, W, H);
    ctx.save();
    if (shake > 0 && !reducedMotion()) ctx.translate((Math.random() - 0.5) * shake * 10, (Math.random() - 0.5) * shake * 6);

    ctx.fillStyle = '#475569';
    ctx.fillRect(LEFT_X - 18, 130, 18, 200);
    ctx.fillRect(RIGHT_X, 130, 18, 200);

    ctx.fillStyle = `rgba(74, 222, 128, ${0.25 + flash * 0.45})`;
    ctx.fillRect(LEFT_X, 145, 58, 170);
    ctx.fillRect(RIGHT_X - 58, 145, 58, 170);

    const layerH = 26 + sim.layers * 22;
    ctx.fillStyle = '#b45309';
    ctx.fillRect(LEFT_X, H / 2 - layerH / 2, RIGHT_X - LEFT_X, layerH);

    ctx.fillStyle = '#facc15';
    ctx.fillRect(sim.guideX - 6, 85, 12, 290);
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(sim.guideX, 85);
    ctx.lineTo(sim.guideX, H / 2);
    ctx.stroke();

    sparks.pool.forEach((p) => {
      if (!p.active) return;
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = '#fde68a';
      ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
    });
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  /* ---------------- gameplay glue ---------------- */

  function applyReverse() {
    if (!session.isRunning) return;
    const gx = sim.guideX;
    const res = reverseSim(sim);
    if (res.kind === 'clean') {
      if (!reducedMotion()) { sparks.burst(gx, H / 2, 10); flash = 1; }
      audio.blip(520 + sim.layers * 90, 0.12);
      if (res.finished) {
        say(`Coil complete! All ${STAGES} bobbins wound.`);
      } else if (res.coilComplete) {
        audio.blip(880, 0.22, 'sine');
        say(`Coil complete! Starting HV bobbin ${sim.stage}.`, 3.5);
      } else {
        say(`Clean flange reversal! Winding layer ${sim.layers + 1}.`, 3.5);
      }
    } else {
      audio.blip(150, 0.14, 'square');
      say('Reversed early \u2014 wait until the wire guide reaches the green flange!', 3.5);
    }
    updateHud();
    toHub({ type: 'ARCADEVERSE_GAME_SCORE', score: sim.score });
    if (res.finished) session.send('FINISH');
  }

  function frame(now) {
    rafId = null;
    if (!session.isRunning) return;
    const dt = clock.tick(now);
    const pile = stepSim(sim, dt, parseInt(pitchSlider.value, 10));
    if (pile) {
      shake = 1;
      audio.blip(110, 0.18, 'sawtooth');
      say(pile === 'pile-right'
        ? 'Wire piled up against right flange! Reverse slightly earlier.'
        : 'Wire piled up against left flange! Reverse slightly earlier.', 3.5);
      updateHud();
    }
    timers.tick(dt);
    sparks.update(dt);
    flash = Math.max(0, flash - dt * 3);
    shake = Math.max(0, shake - dt * 4);
    render();
    if (session.isRunning) rafId = requestAnimationFrame(frame);
  }

  function startLoop() {
    if (rafId !== null || torndown) return;
    clock.reset();
    rafId = requestAnimationFrame(frame);
  }

  function stopLoop() {
    if (rafId !== null) { cancelAnimationFrame(rafId); rafId = null; }
    clock.reset();
  }

  function resetRun() {
    sim = createSim();
    timers.clear();
    hintTimer = 0;
    sparks.clear();
    flash = 0;
    shake = 0;
    clock.zero();
    pitchSlider.value = '50';
    pitchVal.textContent = '50';
    say('Reverse the magnet-wire guide when it hits either green bobbin flange to lay smooth layers.');
    updateHud();
  }

  function commitRun(completed) {
    stats = mergeRun(stats, sim, completed);
    saveStats(getStorage, stats);
  }

  /* ---------------- dialogs: focus trap + restore ---------------- */

  const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])';

  function visibleFocusables(container) {
    return Array.from(container.querySelectorAll(FOCUSABLE)).filter((el) => el.offsetParent !== null || el === document.activeElement);
  }

  function trapTab(e, container) {
    if (e.key !== 'Tab') return;
    const items = visibleFocusables(container);
    if (!items.length) { e.preventDefault(); return; }
    const first = items[0];
    const last = items[items.length - 1];
    if (!container.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
    else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  function setBackgroundInert(inert) {
    const shell = document.querySelector('.app-shell');
    if (!shell) return;
    if (inert) shell.setAttribute('inert', '');
    else shell.removeAttribute('inert');
  }

  function showOverlay(kind, focusHelp) {
    const best = Math.max(stats.bestScore, sim.score);
    overlayRestart.hidden = true;
    if (kind === 'START') {
      overlayTitle.textContent = 'Bobbin Traverser';
      overlayText.textContent = `Wind ${LAYERS_PER_COIL} clean layers on each of ${STAGES} coils. Reverse the wire guide as it reaches a green flange.`;
      overlayPrimary.textContent = 'Start Winding';
    } else if (kind === 'PAUSED') {
      overlayTitle.textContent = 'Paused';
      overlayText.textContent = pauseReason === 'auto'
        ? 'Paused because the window lost focus. The guide and the sound are frozen.'
        : 'The guide, timers and sound are frozen until you resume.';
      overlayPrimary.textContent = 'Resume';
      overlayRestart.hidden = false;
    } else {
      overlayTitle.textContent = `All ${STAGES} Coils Wound`;
      overlayText.textContent = `Final score ${sim.score}. Longest clean streak ${sim.bestStreak}.`;
      overlayPrimary.textContent = 'Play Again';
    }
    overlayStats.textContent = `Best score ${best} | Best streak ${Math.max(stats.bestStreak, sim.bestStreak)} | Best coil ${Math.max(stats.bestStage, sim.bestStage)} | Runs completed ${stats.runsCompleted}`;
    overlay.classList.remove('hidden');
    setBackgroundInert(true);
    (focusHelp ? overlayHelp : overlayPrimary).focus();
  }

  function hideOverlay() {
    overlay.classList.add('hidden');
    setBackgroundInert(false);
  }

  function openHelpUi() {
    helpOpener = document.activeElement;
    helpModal.classList.remove('hidden');
    setBackgroundInert(true);
    closeHelpBtn.focus();
  }

  function closeHelpUi(next) {
    helpModal.classList.add('hidden');
    if (next === STATES.PLAYING) { setBackgroundInert(false); return; }
    // Back on an overlay-backed state: the overlay returns, focus lands on its Help button.
    showOverlay(next, true);
  }

  /* ---------------- session wiring ---------------- */

  const session = createSession((next, prev, event) => {
    if (torndown) return;
    pauseBtn.setAttribute('aria-pressed', next === STATES.PAUSED ? 'true' : 'false');
    pauseBtn.querySelector('.btn-label').textContent = next === STATES.PAUSED ? 'Resume' : 'Pause';

    if (event === 'HELP') {
      stopLoop();
      audio.suspend();
      overlay.classList.add('hidden');
      if (prev === STATES.PLAYING) {
        pauseReason = 'user';
        overlayReturnFocus = document.activeElement === document.body ? flipBtn : document.activeElement;
        say('Paused for the rules. Close the rules to continue.');
      }
      openHelpUi();
      return;
    }
    if (event === 'CLOSE') {
      closeHelpUi(next);
      return;
    }
    if (next === STATES.PLAYING) {
      if (event === 'RESTART' || prev === STATES.START) {
        if (event === 'RESTART' && prev !== STATES.GAME_OVER && sim.score > 0) commitRun(false);
        resetRun();
      }
      hideOverlay();
      audio.ensure();
      audio.resume();
      startLoop();
      if (event === 'RESUME') say('Back to winding.', 2);
      if (event === 'RESUME' || event === 'PLAY' || event === 'RESTART') {
        const back = overlayReturnFocus && overlayReturnFocus.isConnected ? overlayReturnFocus : flipBtn;
        back.focus();
        overlayReturnFocus = null;
      }
      if (event === 'RESUME') toHub({ type: 'ARCADEVERSE_GAME_RESUMED' });
      return;
    }
    stopLoop();
    audio.suspend();
    if (next === STATES.PAUSED) {
      overlayReturnFocus = document.activeElement === document.body ? flipBtn : document.activeElement;
      say('Paused.');
      showOverlay('PAUSED');
      render();
      toHub({ type: 'ARCADEVERSE_GAME_PAUSED' });
    } else if (next === STATES.GAME_OVER) {
      const wasBest = sim.score > stats.bestScore;
      commitRun(true);
      overlayReturnFocus = flipBtn;
      updateHud();
      render();
      showOverlay('GAME_OVER');
      toHub({ type: 'ARCADEVERSE_GAME_OVER', details: { score: sim.score, isHighScore: wasBest } });
    }
  });

  function requestPause(reason) {
    if (!session.can('PAUSE')) return false;
    pauseReason = reason;
    return session.send('PAUSE');
  }

  function togglePause() {
    if (session.state === STATES.PLAYING) requestPause('user');
    else if (session.state === STATES.PAUSED) session.send('RESUME');
  }

  function startOrRestart() {
    if (session.can('PLAY')) return session.send('PLAY');
    return session.send('RESTART');
  }

  /* ---------------- events ---------------- */

  on(pitchSlider, 'input', () => { pitchVal.textContent = pitchSlider.value; });
  on(flipBtn, 'click', applyReverse);
  on(canvas, 'pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (session.isRunning) { e.preventDefault(); applyReverse(); }
  });
  on(resetBtn, 'click', () => {
    if (session.can('RESTART')) session.send('RESTART');
    else if (session.can('PLAY')) session.send('PLAY');
  });
  on(pauseBtn, 'click', togglePause);
  on(muteBtn, 'click', () => { setAudioPrefs({ muted: !audio.muted }, true); });
  on(helpBtn, 'click', () => session.send('HELP'));
  on(closeHelpBtn, 'click', () => session.send('CLOSE'));
  on(overlayPrimary, 'click', () => {
    if (session.state === STATES.PAUSED) session.send('RESUME');
    else startOrRestart();
  });
  on(overlayHelp, 'click', () => session.send('HELP'));
  on(overlayRestart, 'click', () => session.send('RESTART'));

  on(window, 'keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const key = e.key;
    const lower = typeof key === 'string' ? key.toLowerCase() : '';

    if (session.state === STATES.HELP_MODAL) {
      if (key === 'Escape') { e.preventDefault(); session.send('CLOSE'); }
      else trapTab(e, helpModal);
      return;
    }
    if (!overlay.classList.contains('hidden') && key === 'Tab') { trapTab(e, overlay); return; }

    if (key === 'Escape' || lower === 'p') {
      if (e.repeat) return;
      if (session.state === STATES.PLAYING || session.state === STATES.PAUSED) { e.preventDefault(); togglePause(); }
      return;
    }
    if (lower === 'r') {
      if (e.repeat) return;
      if (session.can('RESTART') || session.can('PLAY')) { e.preventDefault(); startOrRestart(); }
      return;
    }
    if (lower === 'h' || key === '?') { if (session.can('HELP')) { e.preventDefault(); session.send('HELP'); } return; }
    if (lower === 'm') { setAudioPrefs({ muted: !audio.muted }, true); return; }
    if (e.code === 'Space') {
      const tag = e.target && e.target.tagName;
      if (tag === 'BUTTON') return; // buttons keep their native Space activation
      e.preventDefault();
      if (session.isRunning) { if (!e.repeat) applyReverse(); }
      else if (session.can('PLAY')) session.send('PLAY');
    }
  });

  on(document, 'visibilitychange', () => { if (document.hidden) requestPause('auto'); });
  on(window, 'blur', () => requestPause('auto'));
  on(window, 'pagehide', () => { if (sim.score > 0) commitRun(false); });

  on(window, 'message', (e) => {
    const data = e.data;
    if (!data || typeof data !== 'object') return;
    if (window.parent !== window && e.source !== window.parent) return;
    switch (data.type) {
      case 'ARCADEVERSE_PAUSE':
        requestPause('auto');
        return;
      case 'ARCADEVERSE_RESUME':
        if (session.state === STATES.PAUSED) session.send('RESUME');
        return;
      case 'ARCADEVERSE_TEARDOWN':
        teardown();
        return;
      default: {
        const prefs = parseHubAudio(data);
        if (prefs) setAudioPrefs(prefs, false);
      }
    }
  });

  function teardown() {
    if (torndown) return;
    if (sim.score > 0) commitRun(false);
    torndown = true;
    stopLoop();
    timers.clear();
    sparks.clear();
    audio.close();
    session.dispose();
    ac.abort();
    setBackgroundInert(false);
  }

  /* ---------------- boot ---------------- */

  renderMute();
  updateHud();
  render();
  toHub({ type: 'ARCADEVERSE_REQUEST_AUDIO_CONFIG' });
  showOverlay('START');
})();
