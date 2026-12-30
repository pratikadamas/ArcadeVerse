(function () {
  'use strict';

  var STORAGE_KEY = 'arcadeverse:dam-intake-trash:best';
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
    bays: [0, 0, 0, 0],
    headLoss: 0,
    spawnTimer: 1.0,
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
    state.bays = [1, 0, 1, 0];
    state.headLoss = 10;
    state.spawnTimer = 1.1;
    state.lastTs = performance.now();
    el.status.textContent = 'Hoist driftwood [1-4] before head loss hits 100%.';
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

  function hoistBay(idx) {
    if (state.mode !== 'playing') return;
    if (state.bays[idx] <= 0) return;
    state.bays[idx] -= 1;
    state.score += 30;
    state.headLoss = Math.max(0, state.headLoss - 12);
    if (state.score >= state.level * 240) state.level += 1;
    if (state.score > state.best) {
      state.best = state.score;
      writeBest(state.best);
    }
    el.status.textContent = 'Hoisted driftwood from Bay ' + (idx + 1) + '.';
    syncHud();
  }

  function update(dt) {
    if (state.mode !== 'playing') return;

    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      var idx = Math.floor(Math.random() * 4);
      state.bays[idx] = Math.min(5, state.bays[idx] + 1);
      state.spawnTimer = Math.max(0.45, 1.35 - state.level * 0.1);
    }

    var totalLogs = state.bays[0] + state.bays[1] + state.bays[2] + state.bays[3];
    state.headLoss = Math.max(0, Math.min(100, state.headLoss + (totalLogs * 2.4 - 4) * dt));

    if (state.headLoss >= 100) {
      state.lives -= 1;
      state.headLoss = 30;
      state.bays = [0, 0, 0, 0];
      el.status.textContent = 'Turbine screen tripped! Emergency flush cleared bays.';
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

    ctx.fillStyle = '#0b1b2e';
    ctx.fillRect(0, 0, w, h);

    // Head loss meter
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(40, 26, w - 80, 20);
    ctx.fillStyle = state.headLoss > 75 ? '#f43f5e' : (state.headLoss > 45 ? '#f59e0b' : '#10b981');
    ctx.fillRect(40, 26, (w - 80) * (state.headLoss / 100), 20);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('HEAD LOSS: ' + Math.round(state.headLoss) + '%', 40, 19);

    // 4 submerged intake screens
    var spacing = w / 5;
    for (var i = 0; i < 4; i++) {
      var cx = spacing * (i + 1);
      var bx = cx - 54;
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(bx, 100, 108, 225);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.strokeRect(bx, 100, 108, 225);

      for (var gx = bx + 18; gx < bx + 108; gx += 18) {
        ctx.strokeStyle = 'rgba(148,163,184,0.3)';
        ctx.beginPath();
        ctx.moveTo(gx, 100);
        ctx.lineTo(gx, 325);
        ctx.stroke();
      }

      for (var l = 0; l < state.bays[i]; l++) {
        ctx.fillStyle = '#92400e';
        ctx.fillRect(bx + 8, 290 - l * 36, 92, 24);
        ctx.strokeStyle = '#f59e0b';
        ctx.strokeRect(bx + 8, 290 - l * 36, 92, 24);
      }

      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('BAY ' + (i + 1) + ' [' + (i + 1) + ']', cx, 355);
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

  document.querySelectorAll('[data-bay]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      hoistBay(Number(btn.getAttribute('data-bay')));
    });
  });

  document.addEventListener('keydown', function (event) {
    var k = event.key.toLowerCase();
    if (k === '1' || k === '2' || k === '3' || k === '4') hoistBay(Number(k) - 1);
    else if (k === 'p') togglePause();
    else if (k === 'r') startGame();
  });

  syncHud();
  render();
})();
