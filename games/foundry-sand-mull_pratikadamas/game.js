(function () {
  'use strict';

  var STORAGE_KEY = 'arcadeverse:foundry-sand-mull:best';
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
    batch: 1,
    lives: 3,
    water: 60,
    clay: 60,
    angle: 0,
    scoreTimer: 0,
    rafId: null,
    lastTs: 0
  };

  function syncHud() {
    el.score.textContent = String(state.score);
    el.best.textContent = String(state.best);
    el.level.textContent = String(state.batch);
    el.lives.textContent = String(state.lives);
    el.overlayStart.classList.toggle('hidden', state.mode !== 'start');
    el.overlayPause.classList.toggle('hidden', state.mode !== 'paused');
    el.overlayGameOver.classList.toggle('hidden', state.mode !== 'gameover');
  }

  function startGame() {
    state.mode = 'playing';
    state.score = 0;
    state.batch = 1;
    state.lives = 3;
    state.water = 60;
    state.clay = 60;
    state.scoreTimer = 0;
    state.lastTs = performance.now();
    el.status.textContent = 'Keep Water [W] and Clay [C] inside the 45%–75% green band.';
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

  function addWater() {
    if (state.mode !== 'playing') return;
    state.water = Math.min(100, state.water + 14);
    el.status.textContent = 'Added water mist (' + Math.round(state.water) + '%).';
  }

  function addClay() {
    if (state.mode !== 'playing') return;
    state.clay = Math.min(100, state.clay + 14);
    el.status.textContent = 'Added clay binder (' + Math.round(state.clay) + '%).';
  }

  function update(dt) {
    if (state.mode !== 'playing') return;

    state.angle += dt * (1.4 + state.batch * 0.25);
    var drain = 5.5 + state.batch * 1.1;
    state.water = Math.max(0, state.water - drain * dt);
    state.clay = Math.max(0, state.clay - (drain * 0.85) * dt);

    var waterGood = state.water >= 45 && state.water <= 75;
    var clayGood = state.clay >= 45 && state.clay <= 75;

    if (state.water <= 5 || state.clay <= 5 || state.water >= 98 || state.clay >= 98) {
      state.lives -= 1;
      state.water = 60;
      state.clay = 60;
      el.status.textContent = 'Mold batch crumbled! Fresh sand charged into pan.';
      if (state.lives <= 0) {
        state.mode = 'gameover';
        el.gameoverSummary.textContent = 'Final Score: ' + state.score + ' (Best: ' + state.best + ')';
      }
      syncHud();
    }

    state.scoreTimer += dt;
    if (state.scoreTimer >= 0.5) {
      state.scoreTimer = 0;
      if (waterGood && clayGood) {
        state.score += 25;
        if (state.score >= state.batch * 220) state.batch += 1;
        if (state.score > state.best) {
          state.best = state.score;
          writeBest(state.best);
        }
        syncHud();
      }
    }
  }

  function render() {
    var w = canvas.width;
    var h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    ctx.fillStyle = '#141724';
    ctx.fillRect(0, 0, w, h);

    // Rotating muller pan
    var cx = w / 2;
    var cy = h / 2 + 12;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.beginPath();
    ctx.arc(0, 0, 128, 0, Math.PI * 2);
    ctx.fillStyle = '#292524';
    ctx.fill();
    ctx.strokeStyle = '#78716c';
    ctx.lineWidth = 8;
    ctx.stroke();

    ctx.rotate(state.angle);
    ctx.fillStyle = '#475569';
    ctx.fillRect(-95, -14, 190, 28);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(-82, -26, 36, 52);
    ctx.fillRect(46, -26, 36, 52);
    ctx.restore();

    // Side gauges
    drawGauge(36, 80, 36, 240, state.water, '#38bdf8', 'WATER');
    drawGauge(w - 72, 80, 36, 240, state.clay, '#f59e0b', 'CLAY');
  }

  function drawGauge(x, y, gw, gh, val, color, label) {
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(x, y, gw, gh);
    ctx.fillStyle = 'rgba(16, 185, 129, 0.25)';
    ctx.fillRect(x, y + gh * 0.25, gw, gh * 0.30);
    var fillH = (val / 100) * gh;
    ctx.fillStyle = color;
    ctx.fillRect(x + 4, y + gh - fillH, gw - 8, fillH);
    ctx.strokeStyle = '#64748b';
    ctx.strokeRect(x, y, gw, gh);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, x + gw / 2, y - 10);
    ctx.fillText(Math.round(val) + '%', x + gw / 2, y + gh + 18);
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
  document.getElementById('btn-water').addEventListener('click', addWater);
  document.getElementById('btn-clay').addEventListener('click', addClay);
  document.getElementById('btn-theme').addEventListener('click', function () {
    var isLight = document.documentElement.getAttribute('data-theme') === 'light';
    document.documentElement.setAttribute('data-theme', isLight ? 'dark' : 'light');
  });

  document.addEventListener('keydown', function (event) {
    var k = event.key.toLowerCase();
    if (k === 'w') addWater();
    else if (k === 'c') addClay();
    else if (k === 'p') togglePause();
    else if (k === 'r') startGame();
  });

  syncHud();
  render();
})();
