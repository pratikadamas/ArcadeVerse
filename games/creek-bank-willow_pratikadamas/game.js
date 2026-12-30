(function () {
  'use strict';

  var STORAGE_KEY = 'arcadeverse:creek-bank-willow:best';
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
    season: 1,
    lives: 3,
    bends: [70, 65, 75, 60],
    rates: [5, 7, 4, 6],
    scoreTimer: 0,
    wavePhase: 0,
    rafId: null,
    lastTs: 0
  };

  function syncHud() {
    el.score.textContent = String(state.score);
    el.best.textContent = String(state.best);
    el.level.textContent = String(state.season);
    el.lives.textContent = String(state.lives);
    el.overlayStart.classList.toggle('hidden', state.mode !== 'start');
    el.overlayPause.classList.toggle('hidden', state.mode !== 'paused');
    el.overlayGameOver.classList.toggle('hidden', state.mode !== 'gameover');
  }

  function startGame() {
    state.mode = 'playing';
    state.score = 0;
    state.season = 1;
    state.lives = 3;
    state.bends = [75, 70, 80, 68];
    state.rates = [4.5, 6.2, 5.0, 5.8];
    state.scoreTimer = 0;
    state.lastTs = performance.now();
    el.status.textContent = 'Plant willow cuttings [1–4] to armor every eroding creek bend.';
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

  function plantWillow(idx) {
    if (state.mode !== 'playing') return;
    state.bends[idx] = Math.min(100, state.bends[idx] + 24);
    state.score += 15;
    if (state.score > state.best) {
      state.best = state.score;
      writeBest(state.best);
    }
    el.status.textContent = 'Planted willow cutting at Bend ' + (idx + 1) + ' (' + Math.round(state.bends[idx]) + '% armored).';
    syncHud();
  }

  function update(dt) {
    if (state.mode !== 'playing') return;
    state.wavePhase += dt * 3;

    for (var i = 0; i < 4; i++) {
      state.bends[i] = Math.max(0, state.bends[i] - (state.rates[i] + state.season * 1.1) * dt);
      if (state.bends[i] <= 0) {
        state.lives -= 1;
        state.bends[i] = 60;
        el.status.textContent = 'Bend ' + (i + 1) + ' washed out! Emergency replant placed.';
        if (state.lives <= 0) {
          state.mode = 'gameover';
          el.gameoverSummary.textContent = 'Final Score: ' + state.score + ' (Best: ' + state.best + ')';
        }
        syncHud();
      }
    }

    state.scoreTimer += dt;
    if (state.scoreTimer >= 1) {
      state.scoreTimer = 0;
      state.score += 20;
      if (state.score >= state.season * 240) state.season += 1;
      if (state.score > state.best) {
        state.best = state.score;
        writeBest(state.best);
      }
      syncHud();
    }
  }

  function render() {
    var w = canvas.width;
    var h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    ctx.fillStyle = '#0a1f1a';
    ctx.fillRect(0, 0, w, h);

    // Flowing creek ribbon
    ctx.fillStyle = '#0369a1';
    ctx.beginPath();
    ctx.moveTo(0, 260);
    for (var x = 0; x <= w; x += 24) {
      ctx.lineTo(x, 260 + Math.sin(x * 0.015 + state.wavePhase) * 10);
    }
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    // 4 creek bank bends with root armor bars
    var spacing = w / 5;
    for (var i = 0; i < 4; i++) {
      var cx = spacing * (i + 1);
      var health = state.bends[i];

      // Earthen bank mound
      ctx.fillStyle = '#451a03';
      ctx.beginPath();
      ctx.arc(cx, 260, 56, Math.PI, 0);
      ctx.fill();

      // Willow foliage scaled by root armor
      var canopyR = 14 + (health / 100) * 32;
      ctx.fillStyle = health < 30 ? '#f43f5e' : (health < 55 ? '#f59e0b' : '#10b981');
      ctx.beginPath();
      ctx.arc(cx, 200 - canopyR * 0.3, canopyR, 0, Math.PI * 2);
      ctx.fill();

      // Root armor gauge
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(cx - 50, 96, 100, 18);
      ctx.fillStyle = health < 30 ? '#f43f5e' : (health < 55 ? '#f59e0b' : '#10b981');
      ctx.fillRect(cx - 50, 96, health, 18);
      ctx.strokeStyle = '#64748b';
      ctx.strokeRect(cx - 50, 96, 100, 18);

      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('BEND ' + (i + 1) + ' [' + (i + 1) + ']', cx, 88);
      ctx.fillText(Math.round(health) + '%', cx, 132);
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

  document.querySelectorAll('[data-plot]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      plantWillow(Number(btn.getAttribute('data-plot')));
    });
  });

  document.addEventListener('keydown', function (event) {
    var k = event.key.toLowerCase();
    if (k === '1' || k === '2' || k === '3' || k === '4') plantWillow(Number(k) - 1);
    else if (k === 'p') togglePause();
    else if (k === 'r') startGame();
  });

  syncHud();
  render();
})();
