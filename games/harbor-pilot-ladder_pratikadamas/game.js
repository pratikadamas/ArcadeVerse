(function () {
  'use strict';

  var STORAGE_KEY = 'arcadeverse:harbor-pilot-ladder:best';
  var canvas = document.getElementById('game-canvas');
  var ctx = canvas.getContext('2d');

  var el = {
    score: document.getElementById('hud-score'),
    best: document.getElementById('hud-best'),
    level: document.getElementById('hud-level'),
    lives: document.getElementById('hud-lives'),
    status: document.getElementById('status-msg'),
    overlayStart: document.getElementById('overlay-start'),
    overlayPause: document.getElementById('overlay-pause'),
    overlayGameOver: document.getElementById('overlay-gameover'),
    gameoverSummary: document.getElementById('gameover-summary'),
    btnClamp: document.getElementById('btn-clamp')
  };

  function readBest() {
    try {
      var v = Number(window.localStorage.getItem(STORAGE_KEY));
      return Number.isFinite(v) && v > 0 ? v : 0;
    } catch (err) {
      return 0;
    }
  }

  function writeBest(val) {
    try {
      window.localStorage.setItem(STORAGE_KEY, String(val));
    } catch (err) {
      // Ignore storage errors
    }
  }

  var state = {
    mode: 'start',
    score: 0,
    best: readBest(),
    level: 1,
    lives: 3,
    pilotRung: 0,
    maxRungs: 10,
    clamped: false,
    surgeActive: false,
    surgeTimer: 2.2,
    wavePhase: 0,
    ladderSwing: 0,
    damageCooldown: 0,
    rafId: null,
    lastTs: 0
  };

  function syncHud() {
    el.score.textContent = String(state.score);
    el.best.textContent = String(state.best);
    el.level.textContent = String(state.level);
    el.lives.textContent = String(state.lives);
    el.overlayStart.classList.toggle('hidden', state.mode !== 'start');
    el.overlayPause.classList.toggle('hidden', state.mode !== 'paused');
    el.overlayGameOver.classList.toggle('hidden', state.mode !== 'gameover');
    el.btnClamp.textContent = state.clamped
      ? 'Hull Clamp: LOCKED [Space]'
      : 'Hull Clamp: OPEN [Space]';
  }

  function startGame() {
    state.mode = 'playing';
    state.score = 0;
    state.level = 1;
    state.lives = 3;
    state.pilotRung = 0;
    state.clamped = false;
    state.surgeActive = false;
    state.surgeTimer = 2.0;
    state.damageCooldown = 0;
    state.lastTs = performance.now();
    el.status.textContent = 'Climb upward when calm. Lock the hull clamp during red wave surges.';
    syncHud();
    if (!state.rafId) {
      state.rafId = requestAnimationFrame(loop);
    }
  }

  function togglePause() {
    if (state.mode === 'playing') {
      state.mode = 'paused';
      syncHud();
    } else if (state.mode === 'paused') {
      state.mode = 'playing';
      state.lastTs = performance.now();
      syncHud();
    }
  }

  function toggleClamp() {
    if (state.mode !== 'playing') return;
    state.clamped = !state.clamped;
    el.status.textContent = state.clamped
      ? 'Magnetic hull clamp engaged.'
      : 'Hull clamp released. Climb upward.';
    syncHud();
  }

  function climbStep() {
    if (state.mode !== 'playing') return;
    if (state.clamped) {
      el.status.textContent = 'Release the hull clamp before climbing the next rung.';
      return;
    }
    if (state.surgeActive) {
      if (state.damageCooldown <= 0) {
        state.lives -= 1;
        state.damageCooldown = 1.2;
        el.status.textContent = 'Slipped in heavy chop! Clamp during red swell surges.';
        if (state.lives <= 0) {
          state.mode = 'gameover';
          el.gameoverSummary.textContent = 'Final Score: ' + state.score + ' (Best: ' + state.best + ')';
        }
        syncHud();
      }
      return;
    }

    state.pilotRung += 1;
    state.score += 20;
    if (state.pilotRung >= state.maxRungs) {
      state.pilotRung = 0;
      state.level += 1;
      state.score += 120 + state.level * 20;
      if (state.score > state.best) {
        state.best = state.score;
        writeBest(state.best);
      }
      el.status.textContent = 'Pilot safely aboard! Level ' + state.level + ' approaching.';
    }
    syncHud();
  }

  function update(dt) {
    if (state.mode !== 'playing') return;

    state.wavePhase += dt * (2 + state.level * 0.25);
    if (state.damageCooldown > 0) {
      state.damageCooldown = Math.max(0, state.damageCooldown - dt);
    }

    state.surgeTimer -= dt;
    if (state.surgeTimer <= 0) {
      state.surgeActive = !state.surgeActive;
      state.surgeTimer = state.surgeActive
        ? Math.max(0.9, 1.8 - state.level * 0.08)
        : Math.max(1.1, 2.4 - state.level * 0.1);
      el.status.textContent = state.surgeActive
        ? 'SWELL SURGE! Engage Hull Clamp [Space]!'
        : 'Chop easing. Release clamp and climb [W / Up].';
    }

    var targetSwing = state.clamped ? 0 : (state.surgeActive ? Math.sin(state.wavePhase * 3) * 34 : Math.sin(state.wavePhase) * 6);
    state.ladderSwing += (targetSwing - state.ladderSwing) * Math.min(1, dt * 8);

    if (state.surgeActive && !state.clamped && state.pilotRung > 0 && state.damageCooldown <= 0) {
      state.lives -= 1;
      state.damageCooldown = 1.4;
      el.status.textContent = 'Ladder whipped by chop! Hold Space to lock the magnetic clamp.';
      if (state.lives <= 0) {
        state.mode = 'gameover';
        el.gameoverSummary.textContent = 'Final Score: ' + state.score + ' (Best: ' + state.best + ')';
      }
      syncHud();
    }
  }

  function render() {
    var w = canvas.width;
    var h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    var sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, state.surgeActive ? '#2d1424' : '#0b192c');
    sky.addColorStop(1, '#12304c');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Ship hull on left side
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 56, 310, h - 56);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(0, 56, 310, 12);

    // Deck rail
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(286, 40, 24, 16);

    // Waves
    ctx.fillStyle = state.surgeActive ? '#be123c' : '#0284c7';
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (var x = 0; x <= w; x += 20) {
      var wy = 365 + Math.sin(x * 0.02 + state.wavePhase * 1.4) * (state.surgeActive ? 18 : 7);
      ctx.lineTo(x, wy);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();

    // Ladder ropes & rungs
    var topX = 330;
    var topY = 64;
    var bottomY = 345;
    var swingOffset = state.ladderSwing;

    ctx.strokeStyle = state.clamped ? '#10b981' : (state.surgeActive ? '#f43f5e' : '#f59e0b');
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(topX, topY);
    ctx.lineTo(topX + swingOffset, bottomY);
    ctx.moveTo(topX + 46, topY);
    ctx.lineTo(topX + 46 + swingOffset, bottomY);
    ctx.stroke();

    for (var r = 0; r <= state.maxRungs; r++) {
      var t = r / state.maxRungs;
      var ry = bottomY - t * (bottomY - topY);
      var rx = topX + (1 - t) * swingOffset;
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx + 46, ry);
      ctx.stroke();
    }

    // Magnetic clamp indicator
    ctx.fillStyle = state.clamped ? '#10b981' : '#64748b';
    ctx.fillRect(306, 200, 26, 22);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText(state.clamped ? 'CLAMP LOCKED' : 'CLAMP OPEN', 380, 216);

    // Boarding pilot
    var pt = state.pilotRung / state.maxRungs;
    var py = bottomY - pt * (bottomY - topY);
    var px = topX + 23 + (1 - pt) * swingOffset;
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(px, py - 14, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(px - 8, py - 4, 16, 18);

    // Sea state banner
    ctx.fillStyle = state.surgeActive ? '#fb7185' : '#7dd3fc';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText(state.surgeActive ? 'SEA STATE: HEAVY SURGE - CLAMP NOW' : 'SEA STATE: CALM - SAFE TO CLIMB', 420, 46);
  }

  function loop(ts) {
    var dt = Math.min(0.05, Math.max(0, (ts - state.lastTs) / 1000));
    state.lastTs = ts;
    update(dt);
    render();
    state.rafId = requestAnimationFrame(loop);
  }

  document.getElementById('btn-start').addEventListener('click', startGame);
  document.getElementById('btn-retry').addEventListener('click', startGame);
  document.getElementById('btn-restart').addEventListener('click', startGame);
  document.getElementById('btn-pause').addEventListener('click', togglePause);
  document.getElementById('btn-resume').addEventListener('click', togglePause);
  document.getElementById('btn-climb').addEventListener('click', climbStep);
  el.btnClamp.addEventListener('click', toggleClamp);
  document.getElementById('btn-theme').addEventListener('click', function () {
    var isLight = document.documentElement.getAttribute('data-theme') === 'light';
    document.documentElement.setAttribute('data-theme', isLight ? 'dark' : 'light');
  });

  document.addEventListener('keydown', function (event) {
    var k = event.key.toLowerCase();
    if (k === 'w' || event.key === 'ArrowUp') {
      event.preventDefault();
      climbStep();
    } else if (event.code === 'Space') {
      event.preventDefault();
      toggleClamp();
    } else if (k === 'p') {
      togglePause();
    } else if (k === 'r') {
      startGame();
    }
  });

  syncHud();
  render();
})();
