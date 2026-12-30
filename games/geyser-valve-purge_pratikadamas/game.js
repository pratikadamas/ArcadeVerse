(function () {
  'use strict';

  var STORAGE_KEY = 'arcadeverse:geyser-valve-purge:best';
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
    gameoverSummary: document.getElementById('gameover-summary')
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
    pressures: [20, 35, 15, 28],
    rates: [9, 12, 8, 11],
    steamFlash: [0, 0, 0, 0],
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
  }

  function startGame() {
    state.mode = 'playing';
    state.score = 0;
    state.level = 1;
    state.lives = 3;
    state.pressures = [18, 28, 12, 24];
    state.rates = [8, 11, 7, 10];
    state.steamFlash = [0, 0, 0, 0];
    state.lastTs = performance.now();
    el.status.textContent = 'Bleed valves [1-4] as pressure enters the amber zone.';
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

  function purgeValve(idx) {
    if (state.mode !== 'playing') return;
    var p = state.pressures[idx];
    state.steamFlash[idx] = 0.35;
    if (p >= 55) {
      state.score += Math.round(p * 1.2);
      el.status.textContent = 'Clean purge on Valve ' + (idx + 1) + ' (' + Math.round(p) + '%).';
    } else {
      state.score += 10;
      el.status.textContent = 'Early bleed on Valve ' + (idx + 1) + '. Wait for amber for bonus points.';
    }
    state.pressures[idx] = Math.max(0, p - 65);
    state.rates[idx] = 7 + Math.random() * 6 + state.level * 1.6;
    if (state.score >= state.level * 260) {
      state.level += 1;
    }
    if (state.score > state.best) {
      state.best = state.score;
      writeBest(state.best);
    }
    syncHud();
  }

  function update(dt) {
    if (state.mode !== 'playing') return;

    for (var i = 0; i < 4; i++) {
      if (state.steamFlash[i] > 0) {
        state.steamFlash[i] = Math.max(0, state.steamFlash[i] - dt);
      }
      state.pressures[i] = Math.min(100, state.pressures[i] + state.rates[i] * dt);
      if (state.pressures[i] >= 100) {
        state.lives -= 1;
        state.pressures[i] = 20;
        el.status.textContent = 'Valve ' + (i + 1) + ' seal blew! Pressure reset.';
        if (state.lives <= 0) {
          state.mode = 'gameover';
          el.gameoverSummary.textContent = 'Final Score: ' + state.score + ' (Best: ' + state.best + ')';
        }
        syncHud();
      }
    }
  }

  function render() {
    var w = canvas.width;
    var h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, h);

    var spacing = w / 5;
    for (var i = 0; i < 4; i++) {
      var cx = spacing * (i + 1);
      var p = state.pressures[i];

      if (state.steamFlash[i] > 0) {
        ctx.fillStyle = 'rgba(226, 232, 240, ' + (state.steamFlash[i] * 1.2).toFixed(2) + ')';
        ctx.beginPath();
        ctx.arc(cx, 66, 36, 0, Math.PI * 2);
        ctx.fill();
      }

      // Brass pipe
      ctx.fillStyle = '#334155';
      ctx.fillRect(cx - 28, 100, 56, 225);
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 3;
      ctx.strokeRect(cx - 28, 100, 56, 225);

      var fillH = (p / 100) * 213;
      ctx.fillStyle = p >= 80 ? '#f43f5e' : (p >= 55 ? '#f59e0b' : '#10b981');
      ctx.fillRect(cx - 22, 319 - fillH, 44, fillH);

      // Valve wheel cap
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(cx - 38, 86, 76, 14);

      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 16px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(Math.round(p) + '%', cx, 215);

      ctx.fillStyle = '#cbd5e1';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.fillText('VALVE ' + (i + 1) + ' [' + (i + 1) + ']', cx, 355);
    }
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
  document.getElementById('btn-theme').addEventListener('click', function () {
    var isLight = document.documentElement.getAttribute('data-theme') === 'light';
    document.documentElement.setAttribute('data-theme', isLight ? 'dark' : 'light');
  });

  document.querySelectorAll('[data-valve]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      purgeValve(Number(btn.getAttribute('data-valve')));
    });
  });

  document.addEventListener('keydown', function (event) {
    var k = event.key.toLowerCase();
    if (k === '1' || k === '2' || k === '3' || k === '4') purgeValve(Number(k) - 1);
    else if (k === 'p') togglePause();
    else if (k === 'r') startGame();
  });

  syncHud();
  render();
})();
