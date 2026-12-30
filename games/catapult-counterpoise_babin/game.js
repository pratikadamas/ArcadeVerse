'use strict';

(function (root) {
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
  const LEVEL_COUNT = 12;

  function createClock() {
    const clock = { elapsedMs: 0, running: false, lastTs: 0 };
    clock.start = (now) => {
      clock.running = true;
      clock.lastTs = now; // reset on resume: no jump spike
    };
    // Returns the milliseconds that passed since the previous tick (0 when stopped).
    clock.step = (now) => {
      if (!clock.running) return 0;
      const delta = Math.min(Math.max(now - clock.lastTs, 0), MAX_FRAME_MS);
      clock.elapsedMs += delta;
      clock.lastTs = now;
      return delta;
    };
    clock.stop = (now) => {
      clock.step(now);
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
    // Advances the clock and returns the capped frame delta in milliseconds.
    session.step = () => clock.step(now());
    return session;
  }

  /* ---------------- Scoring ---------------- */

  // Fewer shots score more: 600, 450, 300, 150, then a floor of 100.
  function breachScore(shots) {
    return Math.max(100, 600 - Math.max(0, shots - 1) * 150);
  }

  /* ---------------- Versioned personal stats ---------------- */

  const STORE_VERSION = 1;
  const STORE_KEY = 'av_catapult-counterpoise_babin_stats';

  function defaultStats() {
    return {
      v: STORE_VERSION,
      bestScore: 0,
      bestStage: 0,
      bestStreak: 0,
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
      bestStage: Math.round(cleanNumber(raw.bestStage, 0, LEVEL_COUNT, 0)),
      bestStreak: Math.round(cleanNumber(raw.bestStreak, 0, LEVEL_COUNT, 0)),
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

  // run: { score, stage, streak, timeMs, completed }
  function applyRun(stats, run) {
    const next = sanitizeStats(stats);
    next.bestScore = Math.max(next.bestScore, run.score || 0);
    next.bestStage = Math.max(next.bestStage, run.stage || 0);
    next.bestStreak = Math.max(next.bestStreak, run.streak || 0);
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
    if (data.type !== 'ARCADEVERSE_AUDIO_CONFIG' && data.type !== 'ARCADEVERSE_VOLUME_SYNC' && data.type !== 'AV_MUTE_CHANGE') {
      return null;
    }
    const src = data.type === 'AV_MUTE_CHANGE' ? data.payload : data;
    if (!src || typeof src !== 'object') return null;
    const out = {};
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
    STATES, TRANSITIONS, MAX_FRAME_MS, LEVEL_COUNT, STORE_KEY, STORE_VERSION,
    createClock, createSession, breachScore, defaultStats, sanitizeStats, loadStats, saveStats,
    applyRun, parseHubAudio, formatTime,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof document === 'undefined') return;

  /* ------------------------------------------------------------------
   * Game (browser only)
   * ---------------------------------------------------------------- */

  const canvas = document.getElementById('cc-canvas');
  const ctx = canvas.getContext('2d');
  const lifetime = new AbortController();
  const listen = (target, type, fn, opts) => {
    target.addEventListener(type, fn, Object.assign({ signal: lifetime.signal }, opts || {}));
  };
  const $ = (id) => document.getElementById(id);

  const els = {
    app: document.querySelector('.cc-app'),
    lvl: $('hud-lvl'),
    shots: $('hud-shots'),
    score: $('hud-score'),
    time: $('hud-time'),
    banner: $('cc-banner'),
    inTen: $('in-ten'),
    inAng: $('in-ang'),
    valTen: $('val-ten'),
    valAng: $('val-ang'),
    btnFire: $('btn-fire'),
    btnPrev: $('btn-prev'),
    btnNext: $('btn-next'),
    btnHelp: $('btn-help'),
    btnPause: $('btn-pause'),
    btnSound: $('btn-sound'),
    btnRestart: $('btn-restart'),
    legend: $('legend-keys'),
    startBest: $('start-best'),
    overSummary: $('over-summary'),
    live: $('cc-live'),
    overlays: {
      START: $('overlay-start'),
      PAUSED: $('overlay-pause'),
      HELP_MODAL: $('cc-modal'),
      GAME_OVER: $('overlay-over'),
    },
  };

  const game = {
    lvlIdx: 0,
    shots: 0,
    proj: null,
    target: { x: 640, y: 310, r: 22 },
    breached: false,
    levelScores: [],
    streak: 0,
    bestStreakRun: 0,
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
    function tone(f0, f1, start, dur, type, peak) {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = type || 'sine';
      const t0 = ac.currentTime + start;
      osc.frequency.setValueAtTime(f0, t0);
      if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(peak || 0.2, t0 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g);
      g.connect(master);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    }
    const CUES = {
      fire: () => tone(180, 520, 0, 0.35, 'sawtooth', 0.12),
      miss: () => tone(140, 70, 0, 0.25, 'triangle', 0.18),
      breach: () => { tone(330, 330, 0, 0.14, 'square', 0.1); tone(494, 494, 0.12, 0.14, 'square', 0.1); tone(659, 659, 0.24, 0.3, 'square', 0.1); },
      finish: () => { [330, 415, 494, 659].forEach((f, i) => tone(f, f, i * 0.13, 0.32, 'sine', 0.2)); },
      nav: () => tone(400, 400, 0, 0.05, 'triangle', 0.1),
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

  function announce(text) { els.live.textContent = text; }

  function frame() {
    rafId = 0;
    if (session.state !== STATES.PLAYING) return;
    const deltaMs = session.step();
    update(Math.min(0.05, deltaMs / 1000));
    draw();
    // update() can end the campaign, which stops the loop for good.
    if (session.state === STATES.PLAYING) rafId = root.requestAnimationFrame(frame);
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
    renderOverlays(from, to);
    if (from === STATES.PLAYING && to === STATES.PAUSED) {
      pauseReason = nextPauseReason;
      if (pauseReason !== 'hub') postHub({ type: 'ARCADEVERSE_GAME_PAUSED' });
      announce('Paused. The projectile and the clock are frozen.');
    } else if (from === STATES.PAUSED && to === STATES.PLAYING) {
      if (pauseReason !== 'hub') postHub({ type: 'ARCADEVERSE_GAME_RESUMED' });
      pauseReason = null;
      announce('Resumed.');
    }
    nextPauseReason = 'user';
  }

  function renderOverlays(from, to) {
    const target = els.overlays[to] || null;
    const hadOverlay = !!els.overlays[from] && from !== to;
    if (!hadOverlay && target && to !== STATES.HELP_MODAL) focusMemo.beforeOverlay = document.activeElement;
    if (to === STATES.HELP_MODAL) focusMemo.helpOpener = document.activeElement;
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
    else els.btnFire.focus();
  }

  function closeHelp() { session.closeHelp(); }

  function renderBest() {
    els.startBest.textContent = stats.runsCompleted || stats.bestStage
      ? 'Personal best: ' + stats.bestScore + ' points, ' + stats.bestStage + ' of ' + LEVEL_COUNT + ' fortresses, best streak ' +
        stats.bestStreak + ', ' + stats.runsCompleted + ' campaign' + (stats.runsCompleted === 1 ? '' : 's') + ' completed' +
        (stats.bestTimeMs ? ', fastest ' + formatTime(stats.bestTimeMs) : '') + '.'
      : 'No saved campaigns yet. Breach a fortress to set your first personal best.';
  }

  function totalScore() {
    return game.levelScores.reduce((sum, v) => sum + (v || 0), 0);
  }
  function breachedCount() {
    return game.levelScores.filter(Boolean).length;
  }

  function renderSummary() {
    els.overSummary.textContent = 'All ' + LEVEL_COUNT + ' fortresses breached. Score ' + totalScore() + ' points in ' +
      formatTime(session.clock.elapsedMs) + '. Personal best ' + stats.bestScore + ' points' +
      (stats.bestTimeMs ? ', fastest ' + formatTime(stats.bestTimeMs) : '') + '.';
  }

  /* ---- keyboard map: single source for handlers and the help legend ---- */
  const KEYMAP = [
    { keys: ['space'], combo: 'Space', label: 'Release the torsion arm (Enter presses a focused button)', run: () => fire() },
    { keys: ['p', 'Escape'], combo: 'P or Esc', label: 'Pause or resume', run: () => togglePause('user') },
    { keys: ['r'], combo: 'R', label: 'Restart the campaign', run: () => restartCampaign() },
    { keys: ['m'], combo: 'M', label: 'Mute or unmute sound', run: () => setMuted(!audio.isMuted()) },
    { keys: ['h', '?'], combo: 'H or ?', label: 'Open How to Play', run: () => session.openHelp() },
  ];

  function buildLegend() {
    els.legend.textContent = '';
    KEYMAP.forEach((entry) => {
      const dt = document.createElement('dt');
      const kbd = document.createElement('kbd');
      kbd.textContent = entry.combo;
      dt.appendChild(kbd);
      const dd = document.createElement('dd');
      dd.textContent = entry.label;
      els.legend.appendChild(dt);
      els.legend.appendChild(dd);
    });
  }

  function togglePause(reason) {
    nextPauseReason = reason;
    if (!session.togglePause()) nextPauseReason = 'user';
  }

  /* ---- game rules (unchanged) ---- */
  function loadLevel(idx) {
    game.lvlIdx = (idx + LEVEL_COUNT) % LEVEL_COUNT;
    game.shots = 0;
    game.proj = null;
    game.breached = false;
    game.target = { x: 540 + ((game.lvlIdx * 43) % 220), y: 260 + ((game.lvlIdx * 29) % 100), r: 22 };
    els.banner.classList.add('hidden');
  }

  function fire() {
    if (session.state !== STATES.PLAYING || game.breached || game.proj) return;
    const ten = parseFloat(els.inTen.value);
    const ang = (parseFloat(els.inAng.value) * Math.PI) / 180;
    const speed = ten * 6.8;
    game.proj = { x: 100, y: 370, vx: Math.cos(ang) * speed, vy: -Math.sin(ang) * speed };
    game.shots++;
    audio.cue('fire');
  }

  function showBanner(title, hint) {
    els.banner.textContent = '';
    const a = document.createElement('div');
    a.textContent = title;
    const b = document.createElement('div');
    b.className = 'cc-banner-hint';
    b.textContent = hint;
    els.banner.appendChild(a);
    els.banner.appendChild(b);
    els.banner.classList.remove('hidden');
  }

  function onBreach() {
    game.breached = true;
    game.proj = null;
    const first = game.shots === 1;
    game.streak = first ? game.streak + 1 : 0;
    game.bestStreakRun = Math.max(game.bestStreakRun, game.streak);
    const gained = breachScore(game.shots);
    game.levelScores[game.lvlIdx] = Math.max(game.levelScores[game.lvlIdx] || 0, gained);
    const complete = breachedCount() >= LEVEL_COUNT;
    stats = applyRun(stats, {
      score: totalScore(), stage: breachedCount(), streak: game.bestStreakRun,
      timeMs: session.clock.elapsedMs, completed: complete,
    });
    persist();
    postHub({ type: 'ARCADEVERSE_GAME_SCORE', score: totalScore() });
    if (complete) {
      audio.cue('finish');
      session.finish();
      postHub({ type: 'ARCADEVERSE_GAME_OVER', score: totalScore(), details: { score: totalScore(), isHighScore: totalScore() >= stats.bestScore } });
      return;
    }
    audio.cue('breach');
    showBanner('Fortress ' + (game.lvlIdx + 1) + ' Breached!', 'Click Next Fortress');
    announce('Fortress ' + (game.lvlIdx + 1) + ' breached in ' + game.shots + (game.shots === 1 ? ' shot' : ' shots') + '. Score ' + totalScore() + '.');
  }

  function update(dt) {
    els.valTen.textContent = `${els.inTen.value}%`;
    els.valAng.textContent = `${els.inAng.value} deg`;
    els.lvl.textContent = `${game.lvlIdx + 1} / ${LEVEL_COUNT}`;
    els.shots.textContent = String(game.shots);
    els.score.textContent = String(totalScore());
    els.time.textContent = formatTime(session.clock.elapsedMs);

    const proj = game.proj;
    if (proj) {
      proj.x += proj.vx * dt;
      proj.y += proj.vy * dt;
      proj.vy += 320 * dt;

      if (Math.hypot(proj.x - game.target.x, proj.y - game.target.y) < game.target.r + 10) {
        onBreach();
      } else if (proj.y > 440 || proj.x > 860) {
        game.proj = null;
        audio.cue('miss');
      }
    }
  }

  function draw() {
    const target = game.target;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Ground
    ctx.fillStyle = '#292018';
    ctx.fillRect(0, 400, 840, 40);

    // Catapult
    ctx.fillStyle = '#f97316';
    ctx.fillRect(70, 380, 60, 20);

    // Target wall
    ctx.fillStyle = '#475569';
    ctx.fillRect(target.x - 16, target.y - 40, 32, 140);
    ctx.fillStyle = '#ef4444';
    ctx.beginPath(); ctx.arc(target.x, target.y, target.r, 0, Math.PI * 2); ctx.fill();

    // Projectile
    if (game.proj) {
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath(); ctx.arc(game.proj.x, game.proj.y, 9, 0, Math.PI * 2); ctx.fill();
    }
  }

  function refresh() {
    update(0);
    draw();
  }

  function navigate(delta) {
    if (session.state !== STATES.PLAYING) return;
    loadLevel(game.lvlIdx + delta);
    audio.cue('nav');
    refresh();
  }

  function restartCampaign() {
    if (session.state === STATES.HELP_MODAL) return;
    game.levelScores = [];
    game.streak = 0;
    game.bestStreakRun = 0;
    loadLevel(0);
    session.restart();
    refresh();
    announce('Campaign restarted at fortress 1.');
  }

  /* ---- controls ---- */
  listen(els.btnFire, 'click', fire);
  listen(els.btnPrev, 'click', () => navigate(-1));
  listen(els.btnNext, 'click', () => navigate(1));
  listen(els.btnHelp, 'click', () => session.openHelp());
  listen(els.btnPause, 'click', () => togglePause('user'));
  listen(els.btnSound, 'click', () => setMuted(!audio.isMuted()));
  listen(els.btnRestart, 'click', restartCampaign);
  listen(els.inTen, 'input', () => { if (session.state === STATES.PLAYING && !game.proj) refresh(); });
  listen(els.inAng, 'input', () => { if (session.state === STATES.PLAYING && !game.proj) refresh(); });
  document.querySelectorAll('[data-action]').forEach((btn) => {
    listen(btn, 'click', () => {
      const action = btn.getAttribute('data-action');
      if (action === 'begin') session.begin();
      else if (action === 'resume') togglePause('user');
      else if (action === 'restart') restartCampaign();
      else if (action === 'help') session.openHelp();
      else if (action === 'close-help') closeHelp();
    });
  });

  /* ---- global keys, focus trap, auto pause ---- */
  listen(window, 'keydown', (e) => {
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
    const key = e.code === 'Space' ? 'space' : (e.key.length === 1 ? e.key.toLowerCase() : e.key);

    if (session.state === STATES.HELP_MODAL) {
      if (key === 'Escape' || key === 'h' || key === '?') { e.preventDefault(); closeHelp(); }
      return;
    }
    if (session.state === STATES.START || session.state === STATES.GAME_OVER) {
      if (key === 'r' && session.state === STATES.GAME_OVER) { e.preventDefault(); restartCampaign(); }
      return;
    }
    const entry = KEYMAP.find((k) => k.keys.indexOf(key) !== -1);
    if (!entry) return;
    e.preventDefault();
    entry.run();
  });
  // While playing, Space only releases the arm (as before); Enter presses a focused button.
  // Without this, Space on a just-clicked HUD button would also click it on key release.
  listen(window, 'keyup', (e) => {
    if (e.code === 'Space' && session.state === STATES.PLAYING) e.preventDefault();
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
    game.proj = null;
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

  buildLegend();
  renderSound();
  loadLevel(0);
  refresh();
  renderOverlays(STATES.START, STATES.START);
  // Ask the hub for its current mute / volume; standalone pages simply get no answer.
  postHub({ type: 'ARCADEVERSE_REQUEST_AUDIO_CONFIG' });
})(typeof window !== 'undefined' ? window : globalThis);
