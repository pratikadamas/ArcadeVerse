(() => {
  'use strict';

  const canvas = document.getElementById('tram-canvas');
  const ctx = canvas.getContext('2d');

  const SHIFTS = Array.from({ length: 10 }, (_, i) => ({ wind: 14 + i * 3 }));
  const MAX_DT = 0.05;
  const TOWERS = [0.33, 0.66];
  const WARN_SPEED = 4.0;
  const WARN_DISTANCE = 0.07;
  const SPEED_STEP = 0.5;
  const DEFAULT_BANNER = 'Slow down through tower sheaves (33% and 66%) to keep cabin sway under 14 deg.';

  const STORAGE_KEY = 'cable-sheave_babin123456:profile';
  const SCHEMA_VERSION = 1;
  const DEFAULT_VOLUME = 0.7;

  // Session finite-state machine. Only the transitions listed here are legal.
  const TRANSITIONS = {
    START: ['PLAYING', 'HELP_MODAL'],
    PLAYING: ['PAUSED', 'HELP_MODAL', 'GAME_OVER'],
    PAUSED: ['PLAYING', 'HELP_MODAL'],
    HELP_MODAL: ['START', 'PLAYING', 'PAUSED', 'GAME_OVER'],
    GAME_OVER: ['PLAYING', 'HELP_MODAL']
  };

  const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), [href], [tabindex]:not([tabindex="-1"])';

  const state = {
    shiftIdx: 0,
    pos: 0,
    speed: 5,
    sway: 0,
    swayVel: 0,
    clock: 0,
    done: false,
    failed: false,
    towerWarned: [false, false]
  };
  const fsm = { state: 'START', helpReturn: 'START', reason: '' };
  let destroyed = false;
  let listeners = [];

  const $ = (id) => document.getElementById(id);

  const el = {
    shiftLabel: $('shift-label'),
    progVal: $('prog-val'),
    swayVal: $('sway-val'),
    windVal: $('wind-val'),
    speedSlider: $('speed-slider'),
    speedReadout: $('speed-readout'),
    volumeSlider: $('volume-slider'),
    btnBrake: $('btn-brake'),
    btnReset: $('btn-reset'),
    btnNext: $('btn-next'),
    btnPause: $('btn-pause'),
    btnMute: $('btn-mute'),
    iconSound: $('icon-sound'),
    iconMuted: $('icon-muted'),
    statusBanner: $('status-banner'),
    btnHelp: $('btn-help'),
    btnCloseHelp: $('btn-close-help'),
    app: $('app')
  };

  function on(target, type, handler, options) {
    target.addEventListener(type, handler, options);
    listeners.push({ target, type, handler, options });
  }

  function offAll() {
    listeners.forEach((l) => {
      try { l.target.removeEventListener(l.type, l.handler, l.options); } catch (err) { /* target already gone */ }
    });
    listeners = [];
  }

  /* ------------------------------------------------------------------ */
  /* Versioned profile storage                                          */
  /* ------------------------------------------------------------------ */

  function getStore() {
    try { return window.localStorage || null; } catch (err) { return null; }
  }

  function clampInt(value, max) {
    const n = Number(value);
    if (!Number.isFinite(n) || n < 0) return 0;
    return Math.min(Math.floor(n), max);
  }

  function defaultProfile() {
    return { v: SCHEMA_VERSION, bestShift: 0, cleared: 0, runs: 0, muted: false, volume: DEFAULT_VOLUME };
  }

  function sanitizeProfile(raw) {
    const p = defaultProfile();
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return p;
    if (raw.v !== SCHEMA_VERSION) return p;
    p.bestShift = Math.min(clampInt(raw.bestShift, SHIFTS.length), SHIFTS.length);
    p.cleared = clampInt(raw.cleared, 9999999);
    p.runs = clampInt(raw.runs, 999999);
    p.muted = raw.muted === true;
    if (typeof raw.volume === 'number' && Number.isFinite(raw.volume) && raw.volume >= 0 && raw.volume <= 1) {
      p.volume = Math.round(raw.volume * 100) / 100;
    }
    return p;
  }

  let storageOk = true;

  function loadProfile() {
    const store = getStore();
    if (!store) {
      storageOk = false;
      return defaultProfile();
    }
    try {
      const text = store.getItem(STORAGE_KEY);
      if (text === null || text === undefined) return defaultProfile();
      return sanitizeProfile(JSON.parse(text));
    } catch (err) {
      return defaultProfile();
    }
  }

  function saveProfile() {
    const store = getStore();
    if (!store) {
      storageOk = false;
      return false;
    }
    try {
      store.setItem(STORAGE_KEY, JSON.stringify(profile));
      storageOk = true;
      return true;
    } catch (err) {
      storageOk = false;
      return false;
    }
  }

  const profile = loadProfile();

  /* ------------------------------------------------------------------ */
  /* Audio: lazy context, suspended whenever the simulation is frozen    */
  /* ------------------------------------------------------------------ */

  const audio = { ctx: null, master: null, muted: profile.muted, volume: profile.volume };

  function audioGain() {
    return audio.muted ? 0 : audio.volume;
  }

  function applyGain() {
    if (audio.master && audio.master.gain) audio.master.gain.value = audioGain();
  }

  function ensureAudio() {
    if (audio.ctx || destroyed) return audio.ctx;
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    try {
      audio.ctx = new Ctor();
      audio.master = audio.ctx.createGain();
      audio.master.connect(audio.ctx.destination);
      applyGain();
    } catch (err) {
      audio.ctx = null;
      audio.master = null;
    }
    return audio.ctx;
  }

  function suspendAudio() {
    if (audio.ctx && audio.ctx.state === 'running' && audio.ctx.suspend) {
      try { audio.ctx.suspend(); } catch (err) { /* ignore */ }
    }
  }

  function resumeAudio() {
    if (audio.ctx && audio.ctx.state === 'suspended' && audio.ctx.resume) {
      try { audio.ctx.resume(); } catch (err) { /* ignore */ }
    }
  }

  function closeAudio() {
    if (audio.ctx && audio.ctx.close) {
      try { audio.ctx.close(); } catch (err) { /* ignore */ }
    }
    audio.ctx = null;
    audio.master = null;
  }

  function tone(freq, seconds, type, peak, delay) {
    if (!audio.ctx || !audio.master || audioGain() <= 0) return;
    try {
      const t0 = audio.ctx.currentTime + (delay || 0);
      const osc = audio.ctx.createOscillator();
      const env = audio.ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.exponentialRampToValueAtTime(peak, t0 + 0.01);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
      osc.connect(env);
      env.connect(audio.master);
      osc.start(t0);
      osc.stop(t0 + seconds + 0.02);
    } catch (err) { /* audio is optional */ }
  }

  function setAudioPrefs(muted, volume, persist) {
    audio.muted = !!muted;
    audio.volume = Math.max(0, Math.min(1, volume));
    applyGain();
    renderAudioControls();
    if (persist) {
      profile.muted = audio.muted;
      profile.volume = Math.round(audio.volume * 100) / 100;
      saveProfile();
    }
  }

  function renderAudioControls() {
    const label = audio.muted ? 'Unmute (M)' : 'Mute (M)';
    el.btnMute.setAttribute('aria-pressed', audio.muted ? 'true' : 'false');
    el.btnMute.setAttribute('aria-label', label);
    el.btnMute.setAttribute('title', label);
    el.iconSound.hidden = audio.muted;
    el.iconMuted.hidden = !audio.muted;
    const pct = String(Math.round(audio.volume * 100));
    if (el.volumeSlider.value !== pct) el.volumeSlider.value = pct;
  }

  /* ------------------------------------------------------------------ */
  /* Simulation                                                         */
  /* ------------------------------------------------------------------ */

  function setBanner(kind, text) {
    const cls = kind ? 'status-banner ' + kind : 'status-banner';
    if (el.statusBanner.className !== cls) el.statusBanner.className = cls;
    if (el.statusBanner.textContent !== text) el.statusBanner.textContent = text;
  }

  function setText(node, text) {
    if (node.textContent !== text) node.textContent = text;
  }

  function loadShift(idx) {
    state.shiftIdx = idx;
    state.pos = 0;
    state.sway = 0;
    state.swayVel = 0;
    state.clock = 0;
    state.done = false;
    state.failed = false;
    state.towerWarned = [false, false];
    el.btnNext.disabled = true;
    setBanner('', DEFAULT_BANNER);
    updateHUD();
    draw();
  }

  function updateHUD() {
    setText(el.shiftLabel, `${state.shiftIdx + 1} / ${SHIFTS.length}`);
    setText(el.progVal, `${Math.round(state.pos * 100)}%`);
    setText(el.swayVal, `${Math.abs(state.sway).toFixed(1)} deg`);
    setText(el.windVal, `${SHIFTS[state.shiftIdx].wind} kt`);
    setText(el.speedReadout, state.speed.toFixed(1));
  }

  function nearestTowerGap() {
    return Math.min(...TOWERS.map((t) => Math.abs(state.pos - t)));
  }

  function warnAtTowers() {
    TOWERS.forEach((t, i) => {
      const approaching = state.pos < t && t - state.pos < WARN_DISTANCE;
      if (approaching && state.speed > WARN_SPEED && !state.towerWarned[i]) {
        state.towerWarned[i] = true;
        tone(880, 0.12, 'square', 0.12);
        tone(880, 0.12, 'square', 0.12, 0.2);
      }
    });
    const closing = TOWERS.some((t) => state.pos < t && t - state.pos < WARN_DISTANCE);
    if (!state.done && !state.failed) {
      if (closing && state.speed > WARN_SPEED) setBanner('warn', 'Tower sheave ahead: reduce haul speed below 4.0 m/s.');
      else if (el.statusBanner.className === 'status-banner warn') setBanner('', DEFAULT_BANNER);
    }
  }

  function step(dt) {
    if (state.done || state.failed) return;
    const wind = SHIFTS[state.shiftIdx].wind;
    state.clock += dt;
    state.pos = Math.min(1, state.pos + (state.speed * 0.012) * dt);
    const gust = Math.sin(state.clock * 2.5) * (wind * 0.25);
    state.swayVel += (gust - state.sway * 1.8 - state.swayVel * 0.7) * dt;
    state.sway += state.swayVel * dt * 5;

    const nearTower = nearestTowerGap() < 0.03;
    if ((nearTower && state.speed > 5.5) || Math.abs(state.sway) > 18) {
      state.failed = true;
      setBanner('bad', 'Sheave derailment / excessive sway! Reset and slow down at towers.');
      updateHUD();
      finishRun(false);
      return;
    }
    if (state.pos >= 1) {
      state.done = true;
      setBanner('ok', 'Summit station reached safely!');
      el.btnNext.disabled = state.shiftIdx >= SHIFTS.length - 1;
      profile.cleared += 1;
      profile.bestShift = Math.max(profile.bestShift, state.shiftIdx + 1);
      saveProfile();
      tone(523, 0.14, 'sine', 0.22);
      tone(659, 0.14, 'sine', 0.22, 0.1);
      tone(784, 0.22, 'sine', 0.22, 0.2);
      updateHUD();
      if (state.shiftIdx >= SHIFTS.length - 1) finishRun(true);
      return;
    }
    warnAtTowers();
    updateHUD();
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // Mountain profile
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.moveTo(0, 440); ctx.lineTo(250, 260); ctx.lineTo(500, 190); ctx.lineTo(760, 90); ctx.lineTo(760, 440);
    ctx.closePath(); ctx.fill();

    // Towers
    TOWERS.forEach((t) => {
      const tx = 40 + t * 680;
      const ty = 340 - t * 230;
      ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(tx, ty + 80); ctx.stroke();
    });

    // Cable
    ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(40, 340); ctx.lineTo(720, 110); ctx.stroke();

    // Cabin
    const cx = 40 + state.pos * 680;
    const cy = 340 - state.pos * 230;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((state.sway * Math.PI) / 180);
    ctx.strokeStyle = '#f8fafc'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 22); ctx.stroke();
    ctx.fillStyle = '#38bdf8'; ctx.fillRect(-14, 22, 28, 18);
    ctx.restore();
  }

  /* ------------------------------------------------------------------ */
  /* Fixed clock: advances only while PLAYING                            */
  /* ------------------------------------------------------------------ */

  let rafId = null;
  let lastTs = null;

  function startLoop() {
    if (rafId === null && !destroyed) rafId = window.requestAnimationFrame(frame);
  }

  function stopLoop() {
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    lastTs = null;
  }

  function frame(ts) {
    rafId = null;
    if (destroyed || fsm.state !== 'PLAYING') return;
    if (lastTs === null) lastTs = ts;
    const dt = Math.max(0, Math.min(MAX_DT, (ts - lastTs) / 1000));
    lastTs = ts;
    step(dt);
    draw();
    if (fsm.state === 'PLAYING') rafId = window.requestAnimationFrame(frame);
  }

  /* ------------------------------------------------------------------ */
  /* Overlays: focus trap, inert background, focus restoration           */
  /* ------------------------------------------------------------------ */

  const overlays = {
    START: $('start-modal'),
    PAUSED: $('pause-modal'),
    GAME_OVER: $('over-modal'),
    HELP_MODAL: $('help-modal')
  };
  let activeOverlay = null;
  let focusMemory = {};

  function isInside(root, node) {
    return !!(root && node && root.contains && root.contains(node));
  }

  function insideAnyOverlay(node) {
    return Object.keys(overlays).some((k) => isInside(overlays[k], node));
  }

  function focusablesIn(root) {
    return Array.prototype.filter.call(root.querySelectorAll(FOCUSABLE), (n) => !n.hidden);
  }

  function focusFirst(root) {
    const target = root.querySelector('[data-autofocus]') || focusablesIn(root)[0];
    if (target && target.focus) target.focus();
  }

  function setInert(node, value) {
    if (!node) return;
    if (value) node.setAttribute('inert', '');
    else node.removeAttribute('inert');
  }

  function restoreFocus(node) {
    const usable = node && node !== document.body && node.focus && node.isConnected !== false && !node.hidden;
    const target = usable ? node : el.btnPause;
    if (target && target.focus) target.focus();
  }

  function baseOverlayKey() {
    const base = fsm.state === 'HELP_MODAL' ? fsm.helpReturn : fsm.state;
    return base === 'START' || base === 'PAUSED' || base === 'GAME_OVER' ? base : null;
  }

  function syncOverlays() {
    const base = baseOverlayKey();
    const wanted = fsm.state === 'HELP_MODAL' ? 'HELP_MODAL' : base;

    Object.keys(overlays).forEach((key) => {
      const visible = key === 'HELP_MODAL' ? fsm.state === 'HELP_MODAL' : key === base;
      overlays[key].hidden = !visible;
      setInert(overlays[key], visible && key !== wanted);
    });
    setInert(el.app, wanted !== null);
    document.body.setAttribute('data-state', fsm.state);

    if (wanted === activeOverlay) return;
    const previous = activeOverlay;
    activeOverlay = wanted;
    const current = document.activeElement;

    if (wanted === 'HELP_MODAL') {
      focusMemory.HELP_MODAL = current;
      focusFirst(overlays.HELP_MODAL);
    } else if (previous === 'HELP_MODAL') {
      const back = focusMemory.HELP_MODAL;
      delete focusMemory.HELP_MODAL;
      if (!wanted) restoreFocus(back);
      else if (back && isInside(overlays[wanted], back) && !back.hidden) back.focus();
      else focusFirst(overlays[wanted]);
    } else if (wanted) {
      if (previous) {
        focusMemory[wanted] = focusMemory[previous];
        delete focusMemory[previous];
      } else {
        focusMemory[wanted] = current && !insideAnyOverlay(current) ? current : null;
      }
      focusFirst(overlays[wanted]);
    } else if (previous) {
      const target = focusMemory[previous];
      delete focusMemory[previous];
      restoreFocus(target);
    }
  }

  function trapTab(event) {
    const root = activeOverlay ? overlays[activeOverlay] : null;
    if (!root) return;
    const items = focusablesIn(root);
    if (!items.length) {
      event.preventDefault();
      return;
    }
    const first = items[0];
    const last = items[items.length - 1];
    const current = document.activeElement;
    if (!isInside(root, current)) {
      event.preventDefault();
      first.focus();
    } else if (event.shiftKey && current === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && current === last) {
      event.preventDefault();
      first.focus();
    }
  }

  /* ------------------------------------------------------------------ */
  /* FSM transitions                                                    */
  /* ------------------------------------------------------------------ */

  function statsLine() {
    let text = `Best shift cleared ${profile.bestShift} / ${SHIFTS.length} | Shifts cleared in total ${profile.cleared} | Runs finished ${profile.runs}`;
    if (!storageOk) text += ' | Progress cannot be saved in this browser';
    return text;
  }

  function renderStats() {
    const line = statsLine();
    setText($('start-stats'), line);
    setText($('pause-stats'), line);
    setText($('over-stats'), line);
  }

  function canTransition(to) {
    const allowed = TRANSITIONS[fsm.state];
    if (!allowed || allowed.indexOf(to) === -1) return false;
    if (fsm.state === 'HELP_MODAL' && to !== fsm.helpReturn) return false;
    return true;
  }

  function transition(to, reason) {
    if (destroyed || !canTransition(to)) return false;
    const from = fsm.state;
    if (to === 'HELP_MODAL') fsm.helpReturn = from;
    fsm.state = to;
    fsm.reason = reason || '';

    if (to === 'PLAYING') {
      ensureAudio();
      resumeAudio();
      lastTs = null;
      startLoop();
    } else {
      stopLoop();
      suspendAudio();
    }

    if (to === 'PAUSED') {
      setText($('pause-reason'), fsm.reason || 'The cabin, the wind and the clocks are frozen while you are paused.');
    }
    renderStats();
    syncOverlays();
    updateHUD();
    draw();
    return true;
  }

  function enterPlaying() {
    if (fsm.state === 'PLAYING') {
      lastTs = null;
      return;
    }
    transition('PLAYING');
  }

  function startRun() {
    if (fsm.state !== 'START') return;
    loadShift(0);
    transition('PLAYING');
  }

  function retryShift() {
    if (destroyed || fsm.state === 'HELP_MODAL') return;
    loadShift(state.shiftIdx);
    enterPlaying();
  }

  function restartRun() {
    if (destroyed || fsm.state === 'HELP_MODAL') return;
    loadShift(0);
    enterPlaying();
  }

  function nextShift() {
    if (fsm.state !== 'PLAYING' || !state.done || state.shiftIdx >= SHIFTS.length - 1) return;
    loadShift(state.shiftIdx + 1);
    lastTs = null;
  }

  function togglePause() {
    if (fsm.state === 'PLAYING') transition('PAUSED');
    else if (fsm.state === 'PAUSED') transition('PLAYING');
  }

  function autoPause(reason) {
    if (fsm.state === 'PLAYING') transition('PAUSED', reason);
  }

  function openHelp() {
    if (fsm.state !== 'HELP_MODAL') transition('HELP_MODAL');
  }

  function closeHelp() {
    if (fsm.state === 'HELP_MODAL') transition(fsm.helpReturn);
  }

  function finishRun(cleared) {
    if (fsm.state !== 'PLAYING') return;
    profile.runs += 1;
    saveProfile();
    const shiftNo = state.shiftIdx + 1;
    if (cleared) {
      setText($('over-title'), 'Line complete');
      setText($('over-summary'), `All ${SHIFTS.length} shifts cleared. The cabin reached the summit every time.`);
      setText($('btn-over-retry'), 'Replay shift ' + shiftNo + ' (R)');
    } else {
      setText($('over-title'), `Derailment on shift ${shiftNo}`);
      setText($('over-summary'), `The cabin was lost at ${Math.round(state.pos * 100)}% of the line with ${Math.abs(state.sway).toFixed(1)} deg of sway in a ${SHIFTS[state.shiftIdx].wind} kt wind.`);
      setText($('btn-over-retry'), 'Retry shift ' + shiftNo + ' (R)');
      tone(160, 0.35, 'sawtooth', 0.2);
    }
    transition('GAME_OVER');
  }

  /* ------------------------------------------------------------------ */
  /* Input                                                              */
  /* ------------------------------------------------------------------ */

  function setSpeed(value) {
    const v = Math.max(0, Math.min(10, Math.round(value / SPEED_STEP) * SPEED_STEP));
    state.speed = v;
    el.speedSlider.value = String(v);
    updateHUD();
  }

  function brake() {
    if (fsm.state !== 'PLAYING') return;
    state.sway *= 0.45;
    state.swayVel *= 0.2;
    tone(220, 0.16, 'triangle', 0.2);
    updateHUD();
    draw();
  }

  function onKeyDown(event) {
    if (destroyed || event.ctrlKey || event.metaKey || event.altKey) return;
    const key = event.key;
    if (key === 'Tab') {
      if (activeOverlay) trapTab(event);
      return;
    }
    const lower = typeof key === 'string' ? key.toLowerCase() : '';

    if (key === 'Escape') {
      if (fsm.state === 'HELP_MODAL') closeHelp();
      else if (fsm.state === 'PLAYING' || fsm.state === 'PAUSED') togglePause();
      else return;
      event.preventDefault();
    } else if (lower === 'p') {
      if (fsm.state === 'PLAYING' || fsm.state === 'PAUSED') {
        togglePause();
        event.preventDefault();
      }
    } else if (lower === 'r') {
      if (fsm.state !== 'HELP_MODAL') {
        if (fsm.state === 'START') startRun();
        else retryShift();
        event.preventDefault();
      }
    } else if (lower === 'h' || key === '?') {
      if (fsm.state === 'HELP_MODAL') closeHelp();
      else openHelp();
      event.preventDefault();
    } else if (lower === 'm') {
      setAudioPrefs(!audio.muted, audio.volume, true);
      event.preventDefault();
    } else if (fsm.state === 'PLAYING' && lower === 'w') {
      setSpeed(state.speed + SPEED_STEP);
      event.preventDefault();
    } else if (fsm.state === 'PLAYING' && lower === 's') {
      setSpeed(state.speed - SPEED_STEP);
      event.preventDefault();
    } else if (fsm.state === 'PLAYING' && lower === 'b') {
      brake();
      event.preventDefault();
    }
  }

  function onVisibility() {
    if (document.hidden) autoPause('Paused automatically because this tab was hidden.');
  }

  function onBlur() {
    autoPause('Paused automatically because the window lost focus.');
  }

  function applyHubAudio(cfg) {
    const muted = typeof cfg.muted === 'boolean' ? cfg.muted : audio.muted;
    const volume = typeof cfg.volume === 'number' && Number.isFinite(cfg.volume) ? cfg.volume : audio.volume;
    setAudioPrefs(muted, volume, false);
  }

  function onMessage(event) {
    const data = event && event.data;
    if (!data || typeof data !== 'object') return;
    if (event.source !== window.parent && event.source !== window) return;

    if (data.type === 'ARCADEVERSE_TEARDOWN') {
      teardown();
    } else if (data.type === 'ARCADEVERSE_PAUSE') {
      autoPause('Paused by the arcade hub.');
    } else if (data.type === 'ARCADEVERSE_AUDIO_CONFIG' || data.type === 'ARCADEVERSE_VOLUME_SYNC') {
      applyHubAudio(data);
    } else if (data.type === 'AV_MUTE_CHANGE' && data.payload && typeof data.payload === 'object') {
      applyHubAudio(data.payload);
    }
  }

  function bindControls() {
    on($('btn-start'), 'click', startRun);
    on($('btn-start-help'), 'click', openHelp);
    on(el.btnPause, 'click', togglePause);
    on($('btn-resume'), 'click', togglePause);
    on($('btn-pause-help'), 'click', openHelp);
    on($('btn-pause-retry'), 'click', retryShift);
    on($('btn-pause-restart'), 'click', restartRun);
    on($('btn-over-retry'), 'click', retryShift);
    on($('btn-over-restart'), 'click', restartRun);
    on($('btn-over-help'), 'click', openHelp);
    on(el.btnHelp, 'click', openHelp);
    on(el.btnCloseHelp, 'click', closeHelp);
    on(el.btnReset, 'click', () => {
      if (fsm.state === 'START') startRun();
      else retryShift();
    });
    on(el.btnNext, 'click', nextShift);
    on(el.btnBrake, 'click', brake);
    on(el.btnMute, 'click', () => setAudioPrefs(!audio.muted, audio.volume, true));
    on(el.speedSlider, 'input', (e) => setSpeed(Number(e.target.value)));
    on(el.volumeSlider, 'input', (e) => {
      const pct = Number(e.target.value);
      setAudioPrefs(audio.muted, (Number.isFinite(pct) ? pct : 70) / 100, true);
    });

    on(document, 'keydown', onKeyDown);
    on(document, 'visibilitychange', onVisibility);
    on(window, 'blur', onBlur);
    on(window, 'pagehide', (event) => {
      if (event && event.persisted) autoPause('Paused automatically because the page was hidden.');
      else teardown();
    });
    on(window, 'message', onMessage);
  }

  /* ------------------------------------------------------------------ */
  /* Lifecycle                                                          */
  /* ------------------------------------------------------------------ */

  function teardown() {
    if (destroyed) return;
    stopLoop();
    destroyed = true;
    offAll();
    closeAudio();
    focusMemory = {};
  }

  function init() {
    loadShift(0);
    renderAudioControls();
    renderStats();
    bindControls();
    syncOverlays();

    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({ type: 'ARCADEVERSE_REQUEST_AUDIO_CONFIG' }, '*');
      }
    } catch (err) { /* standalone or sandboxed */ }
  }

  window.CableSheaveSession = Object.freeze({
    getState: () => fsm.state,
    getSnapshot: () => ({
      state: fsm.state,
      shift: state.shiftIdx + 1,
      pos: state.pos,
      sway: state.sway,
      speed: state.speed,
      clock: state.clock,
      done: state.done,
      failed: state.failed,
      muted: audio.muted,
      volume: audio.volume,
      profile: JSON.parse(JSON.stringify(profile))
    })
  });

  init();
})();
