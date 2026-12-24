/**
 * Cryptic Code Breaker: Mastermind Terminal
 * Procedural Randomized Cipher, Feedback Logic Pegs, Accessible Shape Badges, and Web Audio API
 * Author: Babin Bid (Babin123456)
 */

(() => {
  'use strict';

  // --- AUDIO SYNTHESIZER ---
  class SoundSynth {
    constructor() {
      this.ctx = null;
      this.enabled = true;
    }

    init() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) this.ctx = new AudioCtx();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
    }

    playClick(id = 1) {
      if (!this.enabled || !this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const now = this.ctx.currentTime;
      const f = 350 + id * 60;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 1.3, now + 0.05);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.05);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.05);
    }

    playSubmit() {
      if (!this.enabled || !this.ctx) return;
      const now = this.ctx.currentTime;
      [400, 600].forEach((f, i) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, now + i * 0.05);
        gain.gain.setValueAtTime(0.2, now + i * 0.05);
        gain.gain.exponentialRampToValueAtTime(0.01, now + i * 0.05 + 0.08);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now + i * 0.05);
        osc.stop(now + i * 0.05 + 0.08);
      });
    }

    playWin() {
      if (!this.enabled || !this.ctx) return;
      const now = this.ctx.currentTime;
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + i * 0.07);
        gain.gain.setValueAtTime(0.22, now + i * 0.07);
        gain.gain.exponentialRampToValueAtTime(0.01, now + i * 0.07 + 0.18);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now + i * 0.07);
        osc.stop(now + i * 0.07 + 0.18);
      });
    }

    playDefeat() {
      if (!this.enabled || !this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(160, now);
      osc.frequency.linearRampToValueAtTime(40, now + 0.3);
      gain.gain.setValueAtTime(0.25, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.3);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.3);
    }
  }

  // --- GLYPH SPECIFICATIONS ---
  const GLYPHS = {
    1: { id: 1, color: 'cyan', shape: 'square' },
    2: { id: 2, color: 'pink', shape: 'diamond' },
    3: { id: 3, color: 'yellow', shape: 'triangle' },
    4: { id: 4, color: 'purple', shape: 'circle' },
    5: { id: 5, color: 'green', shape: 'hex' },
    6: { id: 6, color: 'orange', shape: 'star' }
  };

  const sound = new SoundSynth();
  const STORAGE_KEY_STREAK = 'arcadeverse_code_breaker_streak';

  // Storage helpers
  function getStoredStreak() {
    try {
      const val = localStorage.getItem(STORAGE_KEY_STREAK);
      return val ? parseInt(val, 10) || 0 : 0;
    } catch (_) {
      return 0;
    }
  }

  function setStoredStreak(val) {
    try {
      localStorage.setItem(STORAGE_KEY_STREAK, String(val));
    } catch (_) {}
  }

  let currentMode = 'standard'; // 'standard' (4 glyphs, 10 turns) or 'hardcore' (5 glyphs, 8 turns)
  let codeLength = 4;
  let maxTurns = 10;

  let secretCode = [];
  let currentGuess = [null, null, null, null];
  let currentTurn = 1;
  let winStreak = getStoredStreak();
  let isGameOver = false;

  // --- INIT GAME ---
  function initGame(mode = 'standard') {
    currentMode = mode;
    codeLength = mode === 'standard' ? 4 : 5;
    maxTurns = mode === 'standard' ? 10 : 8;

    currentTurn = 1;
    currentGuess = new Array(codeLength).fill(null);
    isGameOver = false;

    // Generate Secret Sequence
    secretCode = [];
    for (let i = 0; i < codeLength; i++) {
      const pick = Math.floor(Math.random() * 6) + 1;
      secretCode.push(pick);
    }

    document.getElementById('turn-counter').textContent = `${currentTurn} / ${maxTurns}`;
    document.getElementById('streak-val').textContent = winStreak;
    document.getElementById('ai-status-text').textContent = 'NEO-NET REPOSITORY LOCKED // DECODE CIPHER TO PROCEED';
    document.getElementById('result-modal').classList.add('hidden');
    document.getElementById('rules-modal').classList.add('hidden');

    renderSlots();
    renderHistory();
  }

  function renderSlots() {
    const container = document.getElementById('active-slots');
    container.innerHTML = '';

    for (let i = 0; i < codeLength; i++) {
      const slot = document.createElement('div');
      slot.className = 'slot';

      const val = currentGuess[i];
      if (val !== null && val !== undefined) {
        slot.appendChild(createGlyphElement(val));
      }

      slot.addEventListener('click', () => {
        sound.init();
        if (currentGuess[i] !== null && currentGuess[i] !== undefined) {
          currentGuess[i] = null;
          renderSlots();
        }
      });

      container.appendChild(slot);
    }
  }

  function createGlyphElement(id) {
    const g = GLYPHS[id];
    const el = document.createElement('div');
    el.className = 'palette-glyph';
    el.setAttribute('data-color', g.color);
    el.style.width = '36px';
    el.style.height = '36px';
    el.style.cursor = 'default';

    const s = document.createElement('span');
    s.className = `glyph-shape ${g.shape}`;
    const n = document.createElement('span');
    n.className = 'glyph-num';
    n.textContent = g.id;

    el.appendChild(s);
    el.appendChild(n);
    return el;
  }

  function renderHistory() {
    const board = document.getElementById('history-board');
    board.innerHTML = '';
  }

  // --- SUBMIT GUESS & FEEDBACK LOGIC ---
  function submitGuess() {
    if (isGameOver) return;
    const filledCount = currentGuess.filter(v => v !== null && v !== undefined).length;
    if (filledCount < codeLength) {
      sound.playClick(1);
      return;
    }

    sound.playSubmit();

    // Calculate Mastermind feedback:
    // Bulls (Green): correct symbol & position
    // Cows (Yellow): correct symbol, wrong position
    let bulls = 0;
    let cows = 0;

    const secretCopy = [...secretCode];
    const guessCopy = [...currentGuess];

    // First pass for exact matches
    for (let i = 0; i < codeLength; i++) {
      if (guessCopy[i] === secretCopy[i]) {
        bulls++;
        secretCopy[i] = null;
        guessCopy[i] = null;
      }
    }

    // Second pass for color matches in wrong spot
    for (let i = 0; i < codeLength; i++) {
      if (guessCopy[i] !== null) {
        const foundIdx = secretCopy.indexOf(guessCopy[i]);
        if (foundIdx !== -1) {
          cows++;
          secretCopy[foundIdx] = null;
        }
      }
    }

    addHistoryRow(currentTurn, currentGuess, bulls, cows);

    // Win condition check
    if (bulls === codeLength) {
      triggerVictory();
      return;
    }

    // Defeat check
    if (currentTurn >= maxTurns) {
      triggerDefeat();
      return;
    }

    currentTurn++;
    currentGuess = new Array(codeLength).fill(null);
    document.getElementById('turn-counter').textContent = `${currentTurn} / ${maxTurns}`;
    renderSlots();
  }

  function addHistoryRow(turn, guess, bulls, cows) {
    const board = document.getElementById('history-board');
    const row = document.createElement('div');
    row.className = 'history-row';

    const idx = document.createElement('div');
    idx.className = 'row-index';
    idx.textContent = `#${turn}`;

    const pegs = document.createElement('div');
    pegs.className = 'row-pegs';
    guess.forEach(val => pegs.appendChild(createGlyphElement(val)));

    const fb = document.createElement('div');
    fb.className = 'row-feedback';

    for (let i = 0; i < bulls; i++) {
      const p = document.createElement('span');
      p.className = 'f-peg green';
      fb.appendChild(p);
    }
    for (let i = 0; i < cows; i++) {
      const p = document.createElement('span');
      p.className = 'f-peg yellow';
      fb.appendChild(p);
    }
    const remainingNulls = codeLength - bulls - cows;
    for (let i = 0; i < remainingNulls; i++) {
      const p = document.createElement('span');
      p.className = 'f-peg null';
      fb.appendChild(p);
    }

    row.appendChild(idx);
    row.appendChild(pegs);
    row.appendChild(fb);

    board.appendChild(row);
    board.scrollTop = board.scrollHeight;
  }

  function triggerVictory() {
    isGameOver = true;
    winStreak++;
    setStoredStreak(winStreak);
    document.getElementById('streak-val').textContent = winStreak;
    sound.playWin();

    renderRevealedCode();
    document.getElementById('res-badge').className = 'badge-tag';
    document.getElementById('res-badge').textContent = 'SECURITY CORE OVERRIDDEN';
    document.getElementById('res-title').textContent = 'ACCESS GRANTED';
    document.getElementById('res-desc').textContent = `Decoded secret cipher in ${currentTurn} attempt${currentTurn > 1 ? 's' : ''}! Current win streak: ${winStreak}.`;
    document.getElementById('result-modal').classList.remove('hidden');

    try {
      window.dispatchEvent(new CustomEvent('ARCADEVERSE_GAME_SCORE', {
        detail: { gameId: 'code-breaker', score: (maxTurns - currentTurn + 1) * 200, streak: winStreak }
      }));
    } catch (_) {}
  }

  function triggerDefeat() {
    isGameOver = true;
    winStreak = 0;
    setStoredStreak(0);
    document.getElementById('streak-val').textContent = 0;
    sound.playDefeat();

    renderRevealedCode();
    document.getElementById('res-badge').className = 'badge-tag red';
    document.getElementById('res-badge').textContent = 'CORE LOCKDOWN';
    document.getElementById('res-title').textContent = 'SYSTEM PURGED';
    document.getElementById('res-desc').textContent = `Exhausted ${maxTurns} decryption attempts. The rogue AI locked down the system core.`;
    document.getElementById('result-modal').classList.remove('hidden');

    try {
      window.dispatchEvent(new CustomEvent('ARCADEVERSE_GAME_OVER', {
        detail: { gameId: 'code-breaker', score: 0, streak: 0 }
      }));
    } catch (_) {}
  }

  function renderRevealedCode() {
    const container = document.getElementById('revealed-code');
    container.innerHTML = '';
    secretCode.forEach(val => container.appendChild(createGlyphElement(val)));
  }

  // --- BUTTON CLICKS ---
  document.querySelectorAll('.palette-glyph').forEach(btn => {
    btn.addEventListener('click', () => {
      sound.init();
      if (isGameOver) return;
      const firstEmptyIndex = currentGuess.findIndex(v => v === null || v === undefined);
      if (firstEmptyIndex !== -1 && firstEmptyIndex < codeLength) {
        const id = parseInt(btn.dataset.id, 10);
        currentGuess[firstEmptyIndex] = id;
        sound.playClick(id);
        renderSlots();
      }
    });
  });

  document.getElementById('btn-clear').addEventListener('click', () => {
    sound.init();
    currentGuess = new Array(codeLength).fill(null);
    renderSlots();
  });

  document.getElementById('btn-submit').addEventListener('click', () => submitGuess());

  document.querySelectorAll('.mode-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.mode-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      initGame(btn.dataset.mode);
    });
  });

  document.getElementById('retry-btn').addEventListener('click', () => initGame(currentMode));

  document.getElementById('help-btn').addEventListener('click', () => {
    document.getElementById('rules-modal').classList.remove('hidden');
  });
  document.getElementById('close-rules-btn').addEventListener('click', () => {
    document.getElementById('rules-modal').classList.add('hidden');
  });

  document.getElementById('sound-btn').addEventListener('click', () => {
    sound.init();
    sound.enabled = !sound.enabled;
    document.getElementById('sound-on').classList.toggle('hidden', !sound.enabled);
    document.getElementById('sound-off').classList.toggle('hidden', sound.enabled);
  });

  window.addEventListener('ARCADEVERSE_TEARDOWN', () => {
    if (sound.ctx && sound.ctx.state !== 'closed') {
      try { sound.ctx.close(); } catch (_) {}
    }
  });

  // Launch initial game
  initGame('standard');
})();


/* Unified Pause Controller, Focus Trap & How-to-Play Overlay (#4659: Code Breaker) */
(function initPauseController_4659() {
  if (typeof window === "undefined" || typeof document === "undefined") return;

  let paused = false;
  let helpOpen = false;
  let muted = false;
  let lastFocused = null;
  let destroyed = false;

  let hudBtn = null;
  let pauseBackdrop = null;
  let helpBackdrop = null;

  function getFocusable(container) {
    if (!container) return [];
    return Array.from(container.querySelectorAll("button, [href], input, select, textarea, [tabindex]:not([tabindex='-1'])"))
      .filter(function (el) { return !el.disabled && el.offsetParent !== null; });
  }

  function openPause(source) {
    if (destroyed || paused) return;
    paused = true;
    lastFocused = document.activeElement;
    if (pauseBackdrop) pauseBackdrop.classList.add("is-open");
    if (hudBtn) {
      hudBtn.textContent = "Resume";
      hudBtn.setAttribute("aria-pressed", "true");
    }
    const first = getFocusable(pauseBackdrop)[0];
    if (first && typeof first.focus === "function") first.focus();
    window.dispatchEvent(new CustomEvent("arcadeverse:pause", { detail: { source: source || "user" } }));
  }

  function closeHelp() {
    helpOpen = false;
    if (helpBackdrop) helpBackdrop.classList.remove("is-open");
    const first = getFocusable(pauseBackdrop)[0];
    if (first && typeof first.focus === "function") first.focus();
  }

  function openHelp() {
    helpOpen = true;
    if (helpBackdrop) helpBackdrop.classList.add("is-open");
    const first = getFocusable(helpBackdrop)[0];
    if (first && typeof first.focus === "function") first.focus();
  }

  function resume() {
    if (!paused) return;
    paused = false;
    helpOpen = false;
    if (helpBackdrop) helpBackdrop.classList.remove("is-open");
    if (pauseBackdrop) pauseBackdrop.classList.remove("is-open");
    if (hudBtn) {
      hudBtn.textContent = "Pause";
      hudBtn.setAttribute("aria-pressed", "false");
    }
    if (lastFocused && typeof lastFocused.focus === "function") {
      try { lastFocused.focus(); } catch (_) {}
    }
    window.dispatchEvent(new CustomEvent("arcadeverse:resume"));
  }

  function togglePause() {
    if (helpOpen) {
      closeHelp();
      return;
    }
    if (paused) resume();
    else openPause("keyboard");
  }

  function trapFocus(event, container) {
    const list = getFocusable(container);
    if (list.length === 0) return;
    const first = list[0];
    const last = list[list.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function onKeyDown(event) {
    if (destroyed) return;
    const tag = event.target && event.target.tagName ? event.target.tagName.toLowerCase() : "";
    if (tag === "input" || tag === "textarea" || tag === "select") return;

    if (event.key === "Escape") {
      event.preventDefault();
      if (helpOpen) closeHelp();
      else if (paused) resume();
      else openPause("escape");
      return;
    }

    if (event.key === "p" || event.key === "P") {
      event.preventDefault();
      togglePause();
      return;
    }

    if (event.key === "Tab" && paused) {
      trapFocus(event, helpOpen ? helpBackdrop : pauseBackdrop);
      return;
    }

    if (paused && (event.key === "ArrowUp" || event.key === "ArrowDown" || event.key === "ArrowLeft" || event.key === "ArrowRight" || event.key === " ")) {
      event.preventDefault();
      event.stopPropagation();
    }
  }

  function makeBtn(text, cls, onClick) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "av-overlay-btn" + (cls ? " " + cls : "");
    b.textContent = text;
    b.addEventListener("click", onClick);
    return b;
  }

  function buildUi() {
    if (document.getElementById("av-pause-btn-4659")) return;

    hudBtn = document.createElement("button");
    hudBtn.id = "av-pause-btn-4659";
    hudBtn.type = "button";
    hudBtn.className = "av-pause-hud-btn";
    hudBtn.textContent = "Pause";
    hudBtn.setAttribute("aria-label", "Pause or resume Code Breaker");
    hudBtn.setAttribute("aria-pressed", "false");
    hudBtn.addEventListener("click", togglePause);
    document.body.appendChild(hudBtn);

    pauseBackdrop = document.createElement("div");
    pauseBackdrop.className = "av-overlay-backdrop";
    pauseBackdrop.setAttribute("role", "dialog");
    pauseBackdrop.setAttribute("aria-modal", "true");
    pauseBackdrop.setAttribute("aria-label", "Code Breaker paused");

    const card = document.createElement("div");
    card.className = "av-overlay-card";
    card.innerHTML =
      '<h2 class="av-overlay-title">Code Breaker Paused</h2>' +
      '<p class="av-overlay-sub">Press <strong>P</strong> or <strong>Esc</strong> to toggle pause. Active inputs are held cleanly while paused.</p>';

    const actions = document.createElement("div");
    actions.className = "av-overlay-actions";
    actions.appendChild(makeBtn("Resume", "is-primary", resume));
    actions.appendChild(makeBtn("How to Play", "", openHelp));
    actions.appendChild(makeBtn("Restart", "", function () { window.location.reload(); }));
    const muteBtn = makeBtn("Sound: On", "", function () {
      muted = !muted;
      muteBtn.textContent = muted ? "Sound: Off" : "Sound: On";
      window.dispatchEvent(new CustomEvent("arcadeverse:mute", { detail: { muted: muted } }));
    });
    actions.appendChild(muteBtn);
    card.appendChild(actions);
    pauseBackdrop.appendChild(card);
    document.body.appendChild(pauseBackdrop);

    helpBackdrop = document.createElement("div");
    helpBackdrop.className = "av-overlay-backdrop";
    helpBackdrop.setAttribute("role", "dialog");
    helpBackdrop.setAttribute("aria-modal", "true");
    helpBackdrop.setAttribute("aria-label", "How to play Code Breaker");
    const hCard = document.createElement("div");
    hCard.className = "av-overlay-card";
    hCard.innerHTML =
      '<h2 class="av-overlay-title">How to Play - Code Breaker</h2>' +
      '<p class="av-overlay-sub">Use keyboard or touch controls to complete the objective and achieve the highest score.</p>' +
      '<ul class="av-shortcut-list">' +
      '<li><strong>Arrows / WASD</strong> - Move or steer</li>' +
      '<li><strong>Space / Enter</strong> - Primary action</li>' +
      '<li><strong>P / Esc</strong> - Pause or close overlay</li>' +
      '</ul>';
    const hActions = document.createElement("div");
    hActions.className = "av-overlay-actions";
    hActions.appendChild(makeBtn("Back to Pause", "is-primary", closeHelp));
    hCard.appendChild(hActions);
    helpBackdrop.appendChild(hCard);
    document.body.appendChild(helpBackdrop);
  }

  function onVisibilityChange() {
    if (document.hidden && !paused) openPause("visibilitychange");
  }

  function onMessage(event) {
    if (event && event.data && event.data.type === "ARCADEVERSE_TEARDOWN") teardown();
  }

  function teardown() {
    destroyed = true;
    document.removeEventListener("keydown", onKeyDown, true);
    document.removeEventListener("visibilitychange", onVisibilityChange);
    window.removeEventListener("message", onMessage);
    if (hudBtn && hudBtn.parentNode) hudBtn.parentNode.removeChild(hudBtn);
    if (pauseBackdrop && pauseBackdrop.parentNode) pauseBackdrop.parentNode.removeChild(pauseBackdrop);
    if (helpBackdrop && helpBackdrop.parentNode) helpBackdrop.parentNode.removeChild(helpBackdrop);
  }

  function init() {
    if (destroyed) return;
    buildUi();
    document.addEventListener("keydown", onKeyDown, true);
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("message", onMessage);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }

  window.__avPauseController_4659 = {
    isPaused: function () { return paused; },
    pause: openPause,
    resume: resume,
    toggle: togglePause,
    openHelp: openHelp,
    closeHelp: closeHelp,
    teardown: teardown,
  };
})();
