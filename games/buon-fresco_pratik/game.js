(function () {
  "use strict";

  var PIGMENTS = [
    { name: "Ochre", color: "#d97706" },
    { name: "Lapis", color: "#0284c7" },
    { name: "Sienna", color: "#b91c1c" },
    { name: "Terre", color: "#15803d" }
  ];

  var PANELS = 12;
  var TILE_COUNT = 12;
  var DECAY_MS = 600;
  var DECAY_STEP = 2;
  var DRY_LIMIT = 30;
  var LOW_LIMIT = 50;
  var MAX_FRAME_MS = 100;
  var BOND_FLASH_MS = 700;

  var STORAGE_KEY = "buon-fresco_pratik:profile";
  var SCHEMA_VERSION = 1;
  var DEFAULT_VOLUME = 0.7;

  // Session finite-state machine. Only the transitions listed here are legal.
  var TRANSITIONS = {
    START: ["PLAYING", "HELP_MODAL"],
    PLAYING: ["PAUSED", "HELP_MODAL", "GAME_OVER"],
    PAUSED: ["PLAYING", "HELP_MODAL", "GAME_OVER"],
    HELP_MODAL: ["START", "PLAYING", "PAUSED", "GAME_OVER"],
    GAME_OVER: ["PLAYING", "HELP_MODAL"]
  };

  var FOCUSABLE = "button:not([disabled]), input:not([disabled]), [href], [tabindex]:not([tabindex=\"-1\"])";

  var destroyed = false;
  var listeners = [];

  function $(id) {
    return document.getElementById(id);
  }

  function on(target, type, handler, options) {
    target.addEventListener(type, handler, options);
    listeners.push({ target: target, type: type, handler: handler, options: options });
  }

  function offAll() {
    listeners.forEach(function (l) {
      try {
        l.target.removeEventListener(l.type, l.handler, l.options);
      } catch (err) { /* target already gone */ }
    });
    listeners = [];
  }

  /* ------------------------------------------------------------------ */
  /* Versioned profile storage                                          */
  /* ------------------------------------------------------------------ */

  function getStore() {
    try {
      return window.localStorage || null;
    } catch (err) {
      return null;
    }
  }

  function clampInt(value, max) {
    var n = Number(value);
    if (!isFinite(n) || n < 0) return 0;
    return Math.min(Math.floor(n), max);
  }

  function defaultProfile() {
    return { v: SCHEMA_VERSION, bestScore: 0, bestPanels: 0, runs: 0, muted: false, volume: DEFAULT_VOLUME };
  }

  function sanitizeProfile(raw) {
    var p = defaultProfile();
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return p;
    if (raw.v !== SCHEMA_VERSION) return p;
    p.bestScore = clampInt(raw.bestScore, 9999999);
    p.bestPanels = Math.min(clampInt(raw.bestPanels, PANELS), PANELS);
    p.runs = clampInt(raw.runs, 999999);
    p.muted = raw.muted === true;
    if (typeof raw.volume === "number" && isFinite(raw.volume) && raw.volume >= 0 && raw.volume <= 1) {
      p.volume = Math.round(raw.volume * 100) / 100;
    }
    return p;
  }

  var storageOk = true;

  function loadProfile() {
    var store = getStore();
    if (!store) {
      storageOk = false;
      return defaultProfile();
    }
    try {
      var text = store.getItem(STORAGE_KEY);
      if (text === null || text === undefined) return defaultProfile();
      return sanitizeProfile(JSON.parse(text));
    } catch (err) {
      return defaultProfile();
    }
  }

  function saveProfile() {
    var store = getStore();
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

  var profile = loadProfile();

  /* ------------------------------------------------------------------ */
  /* Audio: lazy context, suspended whenever the simulation is frozen    */
  /* ------------------------------------------------------------------ */

  var audio = { ctx: null, master: null, muted: profile.muted, volume: profile.volume };

  function audioGain() {
    return audio.muted ? 0 : audio.volume;
  }

  function applyGain() {
    if (audio.master && audio.master.gain) audio.master.gain.value = audioGain();
  }

  function ensureAudio() {
    if (audio.ctx || destroyed) return audio.ctx;
    var Ctor = window.AudioContext || window.webkitAudioContext;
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
    if (audio.ctx && audio.ctx.state === "running" && audio.ctx.suspend) {
      try { audio.ctx.suspend(); } catch (err) { /* ignore */ }
    }
  }

  function resumeAudio() {
    if (audio.ctx && audio.ctx.state === "suspended" && audio.ctx.resume) {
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
      var t0 = audio.ctx.currentTime + (delay || 0);
      var osc = audio.ctx.createOscillator();
      var env = audio.ctx.createGain();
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

  /* ------------------------------------------------------------------ */
  /* Run state                                                          */
  /* ------------------------------------------------------------------ */

  var state = {
    panel: 1,
    score: 0,
    moisture: 100,
    selectedPigment: 0,
    targets: [],
    painted: [],
    bonded: 0,
    elapsed: 0,
    decayAcc: 0,
    flash: 0
  };

  var fsm = { state: "START", helpReturn: "START", reason: "" };
  var lastRunSummary = "";

  var tiles = [];

  function generatePanel() {
    state.targets = [];
    state.painted = [];
    for (var i = 0; i < TILE_COUNT; i++) {
      state.targets.push(Math.floor(Math.random() * PIGMENTS.length));
      state.painted.push(-1);
    }
    state.moisture = 100;
  }

  function resetSession() {
    state.panel = 1;
    state.score = 0;
    state.selectedPigment = 0;
    state.bonded = 0;
    state.elapsed = 0;
    state.decayAcc = 0;
    state.flash = 0;
    generatePanel();
    setStatus("Paint each tile to match its Sinopia border while Moisture >= 30%.");
    renderPigments();
    buildGrid();
    updateHud();
  }

  function setStatus(text) {
    var node = $("bf-status");
    if (node && node.textContent !== text) node.textContent = text;
  }

  /* ------------------------------------------------------------------ */
  /* Rendering                                                          */
  /* ------------------------------------------------------------------ */

  function renderPigments() {
    var wrap = $("bf-pigments");
    wrap.innerHTML = "";
    PIGMENTS.forEach(function (p, idx) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "bf-pig-btn" + (idx === state.selectedPigment ? " bf-active" : "");
      btn.style.background = p.color;
      btn.textContent = p.name;
      btn.setAttribute("aria-pressed", idx === state.selectedPigment ? "true" : "false");
      btn.setAttribute("title", p.name + " (" + (idx + 1) + ")");
      btn.addEventListener("click", function () {
        selectPigment(idx);
      });
      wrap.appendChild(btn);
    });
  }

  function selectPigment(idx) {
    if (fsm.state !== "PLAYING") return;
    state.selectedPigment = idx;
    renderPigments();
  }

  function tileLabel(i) {
    var target = PIGMENTS[state.targets[i]].name;
    var painted = state.painted[i] === -1 ? "unpainted" : PIGMENTS[state.painted[i]].name;
    return "Tile " + (i + 1) + ", target " + target + ", " + painted;
  }

  function paintTileView(i) {
    var tile = tiles[i];
    if (!tile) return;
    tile.style.borderColor = PIGMENTS[state.targets[i]].color;
    tile.style.background = state.painted[i] === -1 ? "#cbd5e1" : PIGMENTS[state.painted[i]].color;
    tile.setAttribute("aria-label", tileLabel(i));
  }

  function buildGrid() {
    var grid = $("bf-grid");
    grid.innerHTML = "";
    tiles = [];
    state.targets.forEach(function (tIdx, i) {
      var tile = document.createElement("button");
      tile.type = "button";
      tile.className = "bf-tile";
      tile.addEventListener("click", function () {
        onTile(i);
      });
      tiles.push(tile);
      grid.appendChild(tile);
      paintTileView(i);
    });
  }

  function formatTime(ms) {
    var total = Math.floor(ms / 1000);
    var m = Math.floor(total / 60);
    var s = total % 60;
    return m + ":" + (s < 10 ? "0" : "") + s;
  }

  function setText(id, text) {
    var node = $(id);
    if (node && node.textContent !== text) node.textContent = text;
  }

  function updateHud() {
    setText("bf-panel", "Panel " + state.panel + " / " + PANELS);
    setText("bf-score", "Score: " + state.score);
    var dry = state.moisture < DRY_LIMIT;
    setText("bf-moist", "Moisture: " + state.moisture + "%" + (dry ? " (dry)" : ""));
    setText("bf-time", "Time: " + formatTime(state.elapsed));
    var moist = $("bf-moist");
    if (moist) {
      var cls = state.moisture < DRY_LIMIT ? "bf-moist-dry" : state.moisture < LOW_LIMIT ? "bf-moist-low" : "bf-moist-ok";
      if (moist.className !== cls) moist.className = cls;
    }
    var mural = $("bf-mural");
    if (mural) {
      if (state.flash > 0) mural.classList.add("bf-bonded");
      else mural.classList.remove("bf-bonded");
    }
  }

  function statsLine() {
    var text = "Best score " + profile.bestScore + " | Most panels bonded " + profile.bestPanels + " / " + PANELS + " | Runs finished " + profile.runs;
    if (!storageOk) text += " | Progress cannot be saved in this browser";
    return text;
  }

  function renderStats() {
    var line = statsLine();
    setText("bf-start-stats", line);
    setText("bf-pause-stats", line);
    setText("bf-over-stats", line);
  }

  function renderAudioControls() {
    var muteBtn = $("bf-mute-btn");
    var label = audio.muted ? "Unmute (M)" : "Mute (M)";
    if (muteBtn) {
      muteBtn.setAttribute("aria-pressed", audio.muted ? "true" : "false");
      muteBtn.setAttribute("aria-label", label);
      muteBtn.setAttribute("title", label);
    }
    var soundIcon = $("bf-icon-sound");
    var mutedIcon = $("bf-icon-muted");
    if (soundIcon) soundIcon.hidden = audio.muted;
    if (mutedIcon) mutedIcon.hidden = !audio.muted;
    var slider = $("bf-volume");
    if (slider) {
      var pct = String(Math.round(audio.volume * 100));
      if (slider.value !== pct) slider.value = pct;
    }
  }

  /* ------------------------------------------------------------------ */
  /* Overlays: focus trap, inert background, focus restoration           */
  /* ------------------------------------------------------------------ */

  var overlays = {};
  var activeOverlay = null;
  var focusMemory = {};

  function overlayFor(key) {
    return overlays[key] || null;
  }

  function isInside(root, node) {
    return !!(root && node && root.contains && root.contains(node));
  }

  function insideAnyOverlay(node) {
    return Object.keys(overlays).some(function (k) {
      return isInside(overlays[k], node);
    });
  }

  function focusablesIn(root) {
    return Array.prototype.filter.call(root.querySelectorAll(FOCUSABLE), function (n) {
      return !n.hidden;
    });
  }

  function focusFirst(root) {
    var preferred = root.querySelector("[data-autofocus]");
    var target = preferred || focusablesIn(root)[0];
    if (target && target.focus) target.focus();
  }

  function setInert(node, value) {
    if (!node) return;
    if (value) node.setAttribute("inert", "");
    else node.removeAttribute("inert");
  }

  function baseOverlayKey() {
    var base = fsm.state === "HELP_MODAL" ? fsm.helpReturn : fsm.state;
    return base === "START" || base === "PAUSED" || base === "GAME_OVER" ? base : null;
  }

  function syncOverlays() {
    var base = baseOverlayKey();
    var wanted = fsm.state === "HELP_MODAL" ? "HELP_MODAL" : base;

    Object.keys(overlays).forEach(function (key) {
      var visible = key === "HELP_MODAL" ? fsm.state === "HELP_MODAL" : key === base;
      overlays[key].hidden = !visible;
      setInert(overlays[key], visible && key !== wanted);
    });
    setInert($("bf-app"), wanted !== null);
    document.body.setAttribute("data-state", fsm.state);

    if (wanted === activeOverlay) return;
    var previous = activeOverlay;
    activeOverlay = wanted;
    var current = document.activeElement;

    if (wanted === "HELP_MODAL") {
      focusMemory.HELP_MODAL = current;
      focusFirst(overlays.HELP_MODAL);
    } else if (previous === "HELP_MODAL") {
      var back = focusMemory.HELP_MODAL;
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
      var target = focusMemory[previous];
      delete focusMemory[previous];
      restoreFocus(target);
    }
  }

  function restoreFocus(node) {
    var usable = node && node !== document.body && node.focus && node.isConnected !== false && !node.hidden;
    var target = usable ? node : $("bf-pause-btn");
    if (target && target.focus) target.focus();
  }

  function trapTab(event) {
    var root = overlayFor(activeOverlay);
    if (!root) return;
    var items = focusablesIn(root);
    if (!items.length) {
      event.preventDefault();
      return;
    }
    var first = items[0];
    var last = items[items.length - 1];
    var current = document.activeElement;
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
  /* Fixed clock: advances only while PLAYING                            */
  /* ------------------------------------------------------------------ */

  var rafId = null;
  var lastTs = null;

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
    if (destroyed || fsm.state !== "PLAYING") return;
    if (lastTs === null) lastTs = ts;
    var dt = Math.max(0, Math.min(ts - lastTs, MAX_FRAME_MS));
    lastTs = ts;
    tick(dt);
    if (fsm.state === "PLAYING") rafId = window.requestAnimationFrame(frame);
  }

  function tick(dt) {
    state.elapsed += dt;
    state.decayAcc += dt;
    while (state.decayAcc >= DECAY_MS) {
      state.decayAcc -= DECAY_MS;
      if (state.moisture > 0) state.moisture = Math.max(0, state.moisture - DECAY_STEP);
    }
    if (state.flash > 0) state.flash = Math.max(0, state.flash - dt);
    updateHud();
  }

  /* ------------------------------------------------------------------ */
  /* FSM transitions                                                    */
  /* ------------------------------------------------------------------ */

  function canTransition(to) {
    var allowed = TRANSITIONS[fsm.state];
    if (!allowed || allowed.indexOf(to) === -1) return false;
    if (fsm.state === "HELP_MODAL" && to !== fsm.helpReturn) return false;
    return true;
  }

  function transition(to, reason) {
    if (destroyed || !canTransition(to)) return false;
    var from = fsm.state;
    if (to === "HELP_MODAL") fsm.helpReturn = from;
    fsm.state = to;
    fsm.reason = reason || "";

    if (to === "PLAYING") {
      ensureAudio();
      resumeAudio();
      lastTs = null;
      startLoop();
    } else {
      stopLoop();
      suspendAudio();
    }

    if (to === "PAUSED") {
      setText("bf-pause-reason", fsm.reason || "The plaster is not drying while you are paused.");
    }
    renderStats();
    syncOverlays();
    updateHud();
    return true;
  }

  function startRun() {
    if (fsm.state === "PLAYING") return;
    if (fsm.state === "START" || fsm.state === "GAME_OVER") resetSession();
    transition("PLAYING");
  }

  function restartRun() {
    if (destroyed || fsm.state === "HELP_MODAL") return;
    resetSession();
    if (fsm.state === "PLAYING") {
      lastTs = null;
      return;
    }
    transition("PLAYING");
  }

  function togglePause() {
    if (fsm.state === "PLAYING") transition("PAUSED");
    else if (fsm.state === "PAUSED") transition("PLAYING");
  }

  function autoPause(reason) {
    if (fsm.state === "PLAYING") transition("PAUSED", reason);
  }

  function openHelp() {
    if (fsm.state !== "HELP_MODAL") transition("HELP_MODAL");
  }

  function closeHelp() {
    if (fsm.state === "HELP_MODAL") transition(fsm.helpReturn);
  }

  function finishRun(headline) {
    if (fsm.state !== "PLAYING" && fsm.state !== "PAUSED") return;
    profile.runs += 1;
    profile.bestScore = Math.max(profile.bestScore, clampInt(state.score, 9999999));
    profile.bestPanels = Math.max(profile.bestPanels, Math.min(state.bonded, PANELS));
    saveProfile();
    lastRunSummary = headline + " Score " + state.score + ", " + state.bonded + " of " + PANELS + " panels bonded, time " + formatTime(state.elapsed) + ".";
    setText("bf-over-title", state.bonded >= PANELS ? "Mural complete" : "Run ended");
    setText("bf-over-summary", lastRunSummary);
    transition("GAME_OVER");
  }

  /* ------------------------------------------------------------------ */
  /* Gameplay                                                           */
  /* ------------------------------------------------------------------ */

  function onTile(i) {
    if (fsm.state !== "PLAYING") return;
    if (state.moisture < DRY_LIMIT) {
      setStatus("Intonaco too dry! Lay Fresh Intonaco before painting.");
      tone(140, 0.18, "sawtooth", 0.18);
      return;
    }
    state.painted[i] = state.selectedPigment;
    paintTileView(i);
    tone(260 + state.selectedPigment * 90, 0.09, "triangle", 0.22);
    var allMatch = state.targets.every(function (t, k) {
      return state.painted[k] === t;
    });
    if (allMatch) bondPanel();
    updateHud();
  }

  function bondPanel() {
    state.score += 150 + state.moisture;
    state.bonded += 1;
    state.flash = BOND_FLASH_MS;
    tone(523, 0.14, "sine", 0.25, 0);
    tone(659, 0.14, "sine", 0.25, 0.1);
    tone(784, 0.22, "sine", 0.25, 0.2);
    if (state.bonded >= PANELS) {
      updateHud();
      finishRun("Every lunette panel is bonded.");
      return;
    }
    state.panel = (state.panel % PANELS) + 1;
    generatePanel();
    buildGrid();
    setStatus("Giornata mural bonded! Next lunette panel ready.");
  }

  function layPlaster() {
    if (fsm.state !== "PLAYING") return;
    state.moisture = 100;
    setStatus("Fresh wet intonaco laid.");
    tone(330, 0.12, "sine", 0.2);
    updateHud();
  }

  /* ------------------------------------------------------------------ */
  /* Input                                                              */
  /* ------------------------------------------------------------------ */

  function onKeyDown(event) {
    if (destroyed || event.ctrlKey || event.metaKey || event.altKey) return;
    var key = event.key;
    if (key === "Tab") {
      if (activeOverlay) trapTab(event);
      return;
    }
    var lower = typeof key === "string" ? key.toLowerCase() : "";

    if (key === "Escape") {
      if (fsm.state === "HELP_MODAL") closeHelp();
      else if (fsm.state === "PLAYING" || fsm.state === "PAUSED") togglePause();
      else return;
      event.preventDefault();
    } else if (lower === "p") {
      if (fsm.state === "PLAYING" || fsm.state === "PAUSED") {
        togglePause();
        event.preventDefault();
      }
    } else if (lower === "r") {
      if (fsm.state !== "HELP_MODAL") {
        restartRun();
        event.preventDefault();
      }
    } else if (lower === "h" || key === "?") {
      if (fsm.state === "HELP_MODAL") closeHelp();
      else openHelp();
      event.preventDefault();
    } else if (lower === "m") {
      setAudioPrefs(!audio.muted, audio.volume, true);
      event.preventDefault();
    } else if (key >= "1" && key <= String(PIGMENTS.length)) {
      selectPigment(Number(key) - 1);
    }
  }

  function onVisibility() {
    if (document.hidden) autoPause("Paused automatically because this tab was hidden.");
  }

  function onBlur() {
    autoPause("Paused automatically because the window lost focus.");
  }

  function onMessage(event) {
    var data = event && event.data;
    if (!data || typeof data !== "object") return;
    if (event.source !== window.parent && event.source !== window) return;

    if (data.type === "ARCADEVERSE_TEARDOWN") {
      teardown();
    } else if (data.type === "ARCADEVERSE_PAUSE") {
      autoPause("Paused by the arcade hub.");
    } else if (data.type === "ARCADEVERSE_AUDIO_CONFIG" || data.type === "ARCADEVERSE_VOLUME_SYNC") {
      applyHubAudio(data);
    } else if (data.type === "AV_MUTE_CHANGE" && data.payload && typeof data.payload === "object") {
      applyHubAudio(data.payload);
    }
  }

  function applyHubAudio(cfg) {
    var muted = typeof cfg.muted === "boolean" ? cfg.muted : audio.muted;
    var volume = typeof cfg.volume === "number" && isFinite(cfg.volume) ? cfg.volume : audio.volume;
    setAudioPrefs(muted, volume, false);
  }

  function bindControls() {
    on($("bf-start-btn"), "click", startRun);
    on($("bf-start-help-btn"), "click", openHelp);
    on($("bf-pause-btn"), "click", togglePause);
    on($("bf-resume-btn"), "click", togglePause);
    on($("bf-pause-help-btn"), "click", openHelp);
    on($("bf-pause-restart-btn"), "click", restartRun);
    on($("bf-end-btn"), "click", function () {
      finishRun("The run was ended early.");
    });
    on($("bf-again-btn"), "click", restartRun);
    on($("bf-over-help-btn"), "click", openHelp);
    on($("bf-help-btn"), "click", openHelp);
    on($("bf-close-help"), "click", closeHelp);
    on($("bf-restart-btn"), "click", restartRun);
    on($("bf-plaster-btn"), "click", layPlaster);
    on($("bf-mute-btn"), "click", function () {
      setAudioPrefs(!audio.muted, audio.volume, true);
    });
    on($("bf-volume"), "input", function (event) {
      var pct = Number(event.target.value);
      setAudioPrefs(audio.muted, (isFinite(pct) ? pct : 70) / 100, true);
    });

    on(document, "keydown", onKeyDown);
    on(document, "visibilitychange", onVisibility);
    on(window, "blur", onBlur);
    on(window, "pagehide", function (event) {
      if (event && event.persisted) autoPause("Paused automatically because the page was hidden.");
      else teardown();
    });
    on(window, "message", onMessage);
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
    tiles = [];
    focusMemory = {};
  }

  function init() {
    overlays = {
      START: $("bf-start"),
      PAUSED: $("bf-pause"),
      GAME_OVER: $("bf-over"),
      HELP_MODAL: $("bf-help-modal")
    };
    resetSession();
    renderAudioControls();
    renderStats();
    bindControls();
    syncOverlays();

    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({ type: "ARCADEVERSE_REQUEST_AUDIO_CONFIG" }, "*");
      }
    } catch (err) { /* standalone or sandboxed */ }
  }

  window.BuonFrescoSession = Object.freeze({
    getState: function () { return fsm.state; },
    getSnapshot: function () {
      return {
        state: fsm.state,
        panel: state.panel,
        score: state.score,
        moisture: state.moisture,
        elapsed: state.elapsed,
        bonded: state.bonded,
        muted: audio.muted,
        volume: audio.volume,
        profile: JSON.parse(JSON.stringify(profile))
      };
    },
    getTargets: function () { return state.targets.slice(); }
  });

  init();
})();
