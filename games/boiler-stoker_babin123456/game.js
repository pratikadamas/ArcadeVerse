(() => {
  'use strict';

  /* ------------------------------------------------------------------
   * Pure core: session state machine, simulation clock, sim-time timers,
   * particle pool, boiler physics, hub audio parsing and versioned stats.
   * Nothing in this block touches the DOM, so it can be unit tested.
   * ------------------------------------------------------------------ */

  const MAX_FRAME_DT = 0.05;
  const LOW_WATER = 25;
  const CROWN_SHEET = 18;

  const LEVELS = Array.from({ length: 10 }, (_, i) => ({
    id: i + 1,
    distance: 800 + i * 120,
    grade: 1.5 + i * 0.35
  }));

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
        if (event === 'HELP') returnTo = prev === STATES.PLAYING ? STATES.PAUSED : prev;
        if (event === 'CLOSE') next = returnTo;
        state = next;
        if (typeof onChange === 'function') onChange(next, prev, event, detail || null);
        return true;
      },
      dispose() { disposed = true; }
    };
  }

  // After reset() the next tick yields zero elapsed time, so a resume can never jump.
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

  // Fixed-size pool for chimney smoke: no allocation while playing.
  function createParticlePool(size) {
    const pool = [];
    for (let i = 0; i < size; i++) pool.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1 });
    let seed = 11;
    function rnd() {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    return {
      pool,
      get activeCount() { return pool.reduce((n, p) => n + (p.active ? 1 : 0), 0); },
      emit(x, y, count) {
        let made = 0;
        for (let i = 0; i < pool.length && made < count; i++) {
          const p = pool[i];
          if (p.active) continue;
          p.active = true;
          p.x = x + (rnd() - 0.5) * 6;
          p.y = y;
          p.vx = 12 + rnd() * 18;
          p.vy = -(24 + rnd() * 26);
          p.max = p.life = 0.9 + rnd() * 0.7;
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
        });
      },
      clear() { pool.forEach((p) => { p.active = false; }); }
    };
  }

  function createSim() {
    return {
      levelIdx: 0, psi: 145, water: 65, coal: 60, damper: 60, cutoff: 55, injector: false,
      dist: 0, speed: 0, failed: false, won: false,
      score: 0, streak: 0, bestStreak: 0, bestLevel: 1, summits: 0
    };
  }

  // Resets one run on the chosen level. Damper and cutoff keep the player's settings.
  function loadLevel(sim, idx) {
    sim.levelIdx = idx;
    sim.psi = 145;
    sim.water = 65;
    sim.coal = 60;
    sim.dist = 0;
    sim.speed = 0;
    sim.injector = false;
    sim.failed = false;
    sim.won = false;
    sim.bestLevel = Math.max(sim.bestLevel, idx + 1);
  }

  function shovelCoal(sim) {
    sim.coal = Math.min(100, sim.coal + 18);
  }

  // Same boiler physics as before the overhaul. Returns 'fail', 'summit', 'complete' or null.
  function stepSim(sim, dt) {
    if (sim.failed || sim.won) return null;
    const lv = LEVELS[sim.levelIdx];
    sim.coal = Math.max(0, sim.coal - (sim.damper / 100) * 4.5 * dt);
    const heat = (sim.coal / 100) * (sim.damper / 100) * 28;
    const steamUse = (sim.cutoff / 100) * 14 + (sim.injector ? 6 : 0);
    sim.psi = Math.max(20, Math.min(220, sim.psi + (heat - steamUse) * dt));
    sim.water = Math.max(0, Math.min(100, sim.water + (sim.injector ? 7 : -2.2) * dt));

    const tractive = (sim.psi / 160) * (sim.cutoff / 100) * 32;
    sim.speed = Math.max(0, tractive - lv.grade * 2.2);
    sim.dist += sim.speed * dt * 2.5;

    if (sim.water < CROWN_SHEET) {
      sim.failed = true;
      sim.streak = 0;
      return 'fail';
    }
    if (sim.dist >= lv.distance) {
      sim.dist = lv.distance;
      sim.won = true;
      sim.summits += 1;
      sim.streak += 1;
      sim.bestStreak = Math.max(sim.bestStreak, sim.streak);
      sim.score += 100 + lv.id * 50 + Math.round(sim.water);
      return sim.levelIdx >= LEVELS.length - 1 ? 'complete' : 'summit';
    }
    return null;
  }

  // Hub audio bridge: understands the message shapes the hub sends.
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
  const STORAGE_KEY = 'av_boiler_stoker_stats';
  const SCHEMA_VERSION = 1;

  function defaultStats() {
    return { v: SCHEMA_VERSION, bestScore: 0, bestStreak: 0, bestLevel: 1, runsCompleted: 0, muted: false, volume: 0.6 };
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
    base.bestLevel = Math.max(1, nonNegInt(raw.bestLevel, LEVELS.length, 1));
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
    next.bestLevel = Math.max(next.bestLevel, sim.bestLevel);
    if (completed) next.runsCompleted = Math.min(1e6, next.runsCompleted + 1);
    return next;
  }

  const core = {
    STATES, TRANSITIONS, STORAGE_KEY, SCHEMA_VERSION, LEVELS, LOW_WATER, CROWN_SHEET,
    createSession, createClock, createTimers, createParticlePool, createSim, loadLevel, shovelCoal, stepSim,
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
  const canvas = $('loco-canvas');
  const ctx = canvas.getContext('2d');
  const els = {
    level: $('hud-level'),
    psi: $('hud-psi'),
    water: $('hud-water'),
    dist: $('hud-dist'),
    score: $('hud-score'),
    best: $('hud-best'),
    ctrlDamper: $('ctrl-damper'),
    ctrlCutoff: $('ctrl-cutoff'),
    valDamper: $('val-damper'),
    valCutoff: $('val-cutoff'),
    btnCoal: $('btn-coal'),
    btnInjector: $('btn-injector'),
    btnReset: $('btn-reset'),
    btnNext: $('btn-next'),
    btnHelp: $('btn-help'),
    btnPause: $('btn-pause'),
    btnMute: $('btn-mute'),
    btnCloseHelp: $('btn-close-help'),
    helpModal: $('help-modal'),
    status: $('status-banner'),
    overlay: $('session-overlay'),
    overlayTitle: $('overlay-title'),
    overlayText: $('overlay-text'),
    overlayStats: $('overlay-stats'),
    overlayPrimary: $('overlay-primary'),
    overlayRestart: $('overlay-restart'),
    overlayHelp: $('overlay-help')
  };

  const reducedMotionQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  const reducedMotion = () => !!(reducedMotionQuery && reducedMotionQuery.matches);

  const ac = new AbortController();
  const on = (target, type, fn, opts) => target.addEventListener(type, fn, Object.assign({ signal: ac.signal }, opts));

  const getStorage = () => window.localStorage;
  let stats = loadStats(getStorage);
  let sim = createSim();
  const clock = createClock();
  const timers = createTimers();
  const smoke = createParticlePool(40);
  let rafId = null;
  let smokeAcc = 0;
  let flare = 0;
  let warnTimer = 0;
  let pulse = 0;
  let overFlavor = 'fail';
  let pauseReason = '';
  let overlayReturnFocus = null;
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
    apply() { if (this.master) this.master.gain.value = this.muted ? 0 : this.volume; },
    suspend() { if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {}); },
    resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); },
    close() { if (this.ctx) { this.ctx.close().catch(() => {}); this.ctx = null; this.master = null; } },
    blip(freq, dur, type) {
      if (this.muted || !session.isRunning || !this.ensure()) return;
      try {
        const t = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const env = this.ctx.createGain();
        osc.type = type || 'triangle';
        osc.frequency.value = freq;
        env.gain.setValueAtTime(0.0001, t);
        env.gain.exponentialRampToValueAtTime(0.3, t + 0.01);
        env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        osc.connect(env);
        env.connect(this.master);
        osc.onended = () => { try { osc.disconnect(); env.disconnect(); } catch (_) {} };
        osc.start(t);
        osc.stop(t + dur + 0.02);
      } catch (_) {}
    }
  };

  function renderMute() {
    els.btnMute.setAttribute('aria-pressed', audio.muted ? 'true' : 'false');
    els.btnMute.querySelector('.btn-label').textContent = audio.muted ? 'Sound Off' : 'Sound On';
    els.btnMute.querySelector('.mute-slash').style.display = audio.muted ? '' : 'none';
  }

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

  function toHub(message) {
    try {
      if (window.parent && window.parent !== window) window.parent.postMessage(message, '*');
    } catch (_) {}
  }

  /* ---------------- HUD / rendering ---------------- */

  function updateHud() {
    const lv = LEVELS[sim.levelIdx];
    els.level.textContent = `${lv.id} / ${LEVELS.length}`;
    els.psi.textContent = `${Math.round(sim.psi)} PSI`;
    els.water.textContent = `${Math.round(sim.water)}%`;
    els.dist.textContent = `${Math.round(sim.dist)} / ${lv.distance} m`;
    els.score.textContent = String(sim.score);
    els.best.textContent = String(Math.max(stats.bestScore, sim.score));
    els.btnNext.disabled = !(sim.won && sim.levelIdx < LEVELS.length - 1);
  }

  function say(text) { els.status.textContent = text; }

  function draw() {
    const lv = LEVELS[sim.levelIdx];
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#0b0907';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = '#57534e';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(40, 400);
    ctx.lineTo(760, 220);
    ctx.stroke();

    const t = sim.dist / lv.distance;
    const lx = 40 + 720 * t;
    const ly = 400 - 180 * t;

    smoke.pool.forEach((p) => {
      if (!p.active) return;
      ctx.globalAlpha = Math.max(0, (p.life / p.max) * 0.55);
      ctx.fillStyle = '#9ca3af';
      const r = 3 + (1 - p.life / p.max) * 6;
      ctx.fillRect(p.x - r, p.y - r, r * 2, r * 2);
    });
    ctx.globalAlpha = 1;

    ctx.fillStyle = sim.failed ? '#ef4444' : '#f97316';
    ctx.fillRect(lx - 26, ly - 24, 52, 22);

    ctx.fillStyle = `rgba(249, 115, 22, ${Math.min(1, sim.coal / 100 + flare * 0.3)})`;
    ctx.fillRect(60, 50, 120, 24);
    ctx.strokeStyle = '#3d3027';
    ctx.strokeRect(60, 50, 120, 24);

    if (sim.water < LOW_WATER && !sim.failed) {
      ctx.strokeStyle = `rgba(239, 68, 68, ${reducedMotion() ? 0.8 : 0.45 + 0.35 * Math.sin(pulse * 8)})`;
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, canvas.width - 6, canvas.height - 6);
    }
  }

  /* ---------------- gameplay glue ---------------- */

  function resetRun(idx, fresh) {
    if (fresh) {
      sim = createSim();
      sim.damper = parseInt(els.ctrlDamper.value, 10);
      sim.cutoff = parseInt(els.ctrlCutoff.value, 10);
    }
    loadLevel(sim, idx);
    timers.clear();
    warnTimer = 0;
    smoke.clear();
    smokeAcc = 0;
    flare = 0;
    clock.zero();
    els.btnInjector.textContent = 'Toggle Injector';
    els.btnInjector.setAttribute('aria-pressed', 'false');
    say(`Climbing ${LEVELS[idx].grade.toFixed(1)}% mountain grade.`);
    updateHud();
  }

  function commitRun(completed) {
    stats = mergeRun(stats, sim, completed);
    saveStats(getStorage, stats);
  }

  function handleOutcome(outcome) {
    if (outcome === 'fail') {
      audio.blip(90, 0.4, 'sawtooth');
      overFlavor = 'fail';
      say(`Crown sheet uncovered! Keep water glass above ${CROWN_SHEET}%.`);
      toHub({ type: 'ARCADEVERSE_GAME_SCORE', score: sim.score });
      commitRun(false);
      session.send('FINISH');
    } else if (outcome === 'summit') {
      audio.blip(660, 0.25, 'sine');
      say('Summit reached! Timetable run complete.');
      toHub({ type: 'ARCADEVERSE_GAME_SCORE', score: sim.score });
      commitRun(false);
    } else if (outcome === 'complete') {
      audio.blip(880, 0.4, 'sine');
      say('Summit reached! Timetable run complete.');
      overFlavor = 'complete';
      toHub({ type: 'ARCADEVERSE_GAME_SCORE', score: sim.score });
      session.send('FINISH');
    }
  }

  function frame(now) {
    rafId = null;
    if (!session.isRunning) return;
    const dt = clock.tick(now);
    const outcome = stepSim(sim, dt);
    timers.tick(dt);
    pulse += dt;
    flare = Math.max(0, flare - dt * 2);
    if (!reducedMotion() && !sim.failed) {
      smokeAcc += (0.5 + sim.speed * 0.4) * dt;
      while (smokeAcc >= 1) {
        smokeAcc -= 1;
        const t = sim.dist / LEVELS[sim.levelIdx].distance;
        smoke.emit(40 + 720 * t + 14, 400 - 180 * t - 26, 1);
      }
      smoke.update(dt);
    }
    if (sim.water < LOW_WATER && !sim.failed && !warnTimer) {
      audio.blip(440, 0.12, 'square');
      warnTimer = timers.after(1.2, () => { warnTimer = 0; });
    }
    updateHud();
    draw();
    if (outcome) handleOutcome(outcome);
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

  function actionCoal() {
    if (!session.isRunning || sim.failed || sim.won) return;
    shovelCoal(sim);
    flare = 1;
    audio.blip(180, 0.1, 'square');
  }

  function actionInjector() {
    if (!session.isRunning || sim.failed || sim.won) return;
    sim.injector = !sim.injector;
    els.btnInjector.textContent = sim.injector ? 'Injector: ON' : 'Toggle Injector';
    els.btnInjector.setAttribute('aria-pressed', sim.injector ? 'true' : 'false');
    audio.blip(sim.injector ? 520 : 330, 0.1);
  }

  function actionNext() {
    if (!session.isRunning || !sim.won || sim.levelIdx >= LEVELS.length - 1) return;
    resetRun(sim.levelIdx + 1, false);
  }

  /* ---------------- dialogs: focus trap + restore ---------------- */

  const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])';

  function trapTab(e, container) {
    if (e.key !== 'Tab') return;
    const items = Array.from(container.querySelectorAll(FOCUSABLE)).filter((el) => el.offsetParent !== null);
    if (!items.length) { e.preventDefault(); return; }
    const first = items[0];
    const last = items[items.length - 1];
    if (!container.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
    else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  function setBackgroundInert(inert) {
    const shell = document.querySelector('.app');
    if (!shell) return;
    if (inert) shell.setAttribute('inert', '');
    else shell.removeAttribute('inert');
  }

  function showOverlay(kind, focusHelp) {
    const bestScore = Math.max(stats.bestScore, sim.score);
    els.overlayRestart.hidden = true;
    if (kind === 'START') {
      els.overlayTitle.textContent = 'Boiler Stoker';
      els.overlayText.textContent = `Keep the fire hot and the water glass above ${CROWN_SHEET}% while you climb ${LEVELS.length} mountain grades.`;
      els.overlayPrimary.textContent = 'Start Run';
    } else if (kind === 'PAUSED') {
      els.overlayTitle.textContent = 'Paused';
      els.overlayText.textContent = pauseReason === 'auto'
        ? 'Paused because the window lost focus. Steam, water, the train and the sound are frozen.'
        : 'Steam, water, the train and the sound are frozen until you resume.';
      els.overlayPrimary.textContent = 'Resume';
      els.overlayRestart.hidden = false;
    } else if (overFlavor === 'complete') {
      els.overlayTitle.textContent = 'All 10 Grades Climbed';
      els.overlayText.textContent = `Final score ${sim.score}. Longest streak of summits ${sim.bestStreak}.`;
      els.overlayPrimary.textContent = 'Play Again';
    } else {
      els.overlayTitle.textContent = 'Crown Sheet Uncovered';
      els.overlayText.textContent = `The boiler ran dry on run ${LEVELS[sim.levelIdx].id}. Score ${sim.score}.`;
      els.overlayPrimary.textContent = 'Retry Run';
    }
    els.overlayStats.textContent = `Best score ${bestScore} | Best streak ${Math.max(stats.bestStreak, sim.bestStreak)} | Best run ${Math.max(stats.bestLevel, sim.bestLevel)} | Completed ${stats.runsCompleted}`;
    els.overlay.classList.remove('hidden');
    setBackgroundInert(true);
    (focusHelp ? els.overlayHelp : els.overlayPrimary).focus();
  }

  function hideOverlay() {
    els.overlay.classList.add('hidden');
    setBackgroundInert(false);
  }

  function openHelpUi() {
    els.helpModal.classList.remove('hidden');
    setBackgroundInert(true);
    els.btnCloseHelp.focus();
  }

  function closeHelpUi(next) {
    els.helpModal.classList.add('hidden');
    if (next === STATES.PLAYING) { setBackgroundInert(false); return; }
    showOverlay(next, true);
  }

  /* ---------------- session wiring ---------------- */

  const session = createSession((next, prev, event) => {
    if (torndown) return;
    els.btnPause.setAttribute('aria-pressed', next === STATES.PAUSED ? 'true' : 'false');
    els.btnPause.querySelector('.btn-label').textContent = next === STATES.PAUSED ? 'Resume' : 'Pause';

    if (event === 'HELP') {
      stopLoop();
      audio.suspend();
      els.overlay.classList.add('hidden');
      if (prev === STATES.PLAYING) {
        pauseReason = 'user';
        overlayReturnFocus = document.activeElement === document.body ? els.btnCoal : document.activeElement;
        say('Paused for the rules. Close the rules to continue.');
      }
      openHelpUi();
      return;
    }
    if (event === 'CLOSE') { closeHelpUi(next); return; }

    if (next === STATES.PLAYING) {
      if (prev === STATES.START) resetRun(0, true);
      else if (event === 'RESTART') {
        if (prev !== STATES.GAME_OVER && sim.score > 0) commitRun(false);
        if (prev === STATES.GAME_OVER && overFlavor === 'complete') resetRun(0, true);
        else resetRun(sim.levelIdx, false);
      }
      hideOverlay();
      audio.ensure();
      audio.resume();
      startLoop();
      if (event === 'RESUME') say('Back on the footplate.');
      const back = overlayReturnFocus && overlayReturnFocus.isConnected ? overlayReturnFocus : els.btnCoal;
      back.focus();
      overlayReturnFocus = null;
      if (event === 'RESUME') toHub({ type: 'ARCADEVERSE_GAME_RESUMED' });
      return;
    }

    stopLoop();
    audio.suspend();
    if (next === STATES.PAUSED) {
      overlayReturnFocus = document.activeElement === document.body ? els.btnCoal : document.activeElement;
      say('Paused.');
      showOverlay('PAUSED');
      draw();
      toHub({ type: 'ARCADEVERSE_GAME_PAUSED' });
    } else if (next === STATES.GAME_OVER) {
      const wasBest = sim.score > stats.bestScore;
      commitRun(overFlavor === 'complete');
      overlayReturnFocus = els.btnCoal;
      updateHud();
      draw();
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

  on(els.ctrlDamper, 'input', () => {
    sim.damper = parseInt(els.ctrlDamper.value, 10);
    els.valDamper.textContent = `${sim.damper}%`;
  });
  on(els.ctrlCutoff, 'input', () => {
    sim.cutoff = parseInt(els.ctrlCutoff.value, 10);
    els.valCutoff.textContent = `${sim.cutoff}%`;
  });
  on(els.btnCoal, 'click', actionCoal);
  on(els.btnInjector, 'click', actionInjector);
  on(els.btnReset, 'click', () => { if (session.can('RESTART')) session.send('RESTART'); else if (session.can('PLAY')) session.send('PLAY'); });
  on(els.btnNext, 'click', actionNext);
  on(els.btnPause, 'click', togglePause);
  on(els.btnMute, 'click', () => setAudioPrefs({ muted: !audio.muted }, true));
  on(els.btnHelp, 'click', () => session.send('HELP'));
  on(els.btnCloseHelp, 'click', () => session.send('CLOSE'));
  on(els.overlayPrimary, 'click', () => {
    if (session.state === STATES.PAUSED) session.send('RESUME');
    else startOrRestart();
  });
  on(els.overlayHelp, 'click', () => session.send('HELP'));
  on(els.overlayRestart, 'click', () => session.send('RESTART'));

  on(window, 'keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const key = e.key;
    const lower = typeof key === 'string' ? key.toLowerCase() : '';

    if (session.state === STATES.HELP_MODAL) {
      if (key === 'Escape') { e.preventDefault(); session.send('CLOSE'); }
      else trapTab(e, els.helpModal);
      return;
    }
    if (!els.overlay.classList.contains('hidden') && key === 'Tab') { trapTab(e, els.overlay); return; }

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
    if (!session.isRunning || e.repeat) return;
    if (lower === 'c') { e.preventDefault(); actionCoal(); }
    else if (lower === 'i') { e.preventDefault(); actionInjector(); }
    else if (lower === 'n') { e.preventDefault(); actionNext(); }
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
    smoke.clear();
    audio.close();
    session.dispose();
    ac.abort();
    setBackgroundInert(false);
  }

  /* ---------------- boot ---------------- */

  renderMute();
  loadLevel(sim, 0);
  updateHud();
  draw();
  toHub({ type: 'ARCADEVERSE_REQUEST_AUDIO_CONFIG' });
  showOverlay('START');
})();
