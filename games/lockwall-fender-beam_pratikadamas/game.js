(function () {
  'use strict';

  var STORAGE_KEY = 'arcadeverse:lockwall-fender-beam:best';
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
    convoy: 1,
    lives: 3,
    slots: [0, 0, 0],
    timeLeft: 10,
    timeMax: 10,
    rafId: null,
    lastTs: 0
  };

  function setupConvoy(num) {
    state.convoy = num;
    state.slots = [
      Math.floor(Math.random() * 15),
      Math.floor(Math.random() * 15),
      Math.floor(Math.random() * 15)
    ];
    state.timeMax = Math.max(4.0, 10.5 - num * 0.6);
    state.timeLeft = state.timeMax;
    el.status.textContent = 'Convoy #' + num + ' entering! Winch all three oak beams [1-3] into position.';
    syncHud();
  }

  function syncHud() {
    el.score.textContent = String(state.score);
    el.best.textContent = String(state.best);
    el.level.textContent = String(state.convoy);
    el.lives.textContent = String(state.lives);
    el.overlayStart.classList.toggle('hidden', state.mode !== 'start');
    el.overlayPause.classList.toggle('hidden', state.mode !== 'paused');
    el.overlayGameOver.classList.toggle('hidden', state.mode !== 'gameover');
  }

  function startGame() {
    state.mode = 'playing';
    state.score = 0;
    state.lives = 3;
    state.lastTs = performance.now();
    setupConvoy(1);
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

  function winchSlot(idx) {
    if (state.mode !== 'playing') return;
    if (state.slots[idx] >= 100) return;
    state.slots[idx] = Math.min(100, state.slots[idx] + 24);
    state.score += 10;

    if (state.slots[0] >= 100 && state.slots[1] >= 100 && state.slots[2] >= 100) {
      state.score += 100 + Math.round(state.timeLeft * 15);
      if (state.score > state.best) {
        state.best = state.score;
        writeBest(state.best);
      }
      el.status.textContent = 'All fender beams seated! Convoy #' + state.convoy + ' passed safely.';
      setupConvoy(state.convoy + 1);
      return;
    }
    syncHud();
  }

  function update(dt) {
    if (state.mode !== 'playing') return;
    state.timeLeft = Math.max(0, state.timeLeft - dt);
    if (state.timeLeft <= 0) {
      state.lives -= 1;
      if (state.lives <= 0) {
        state.mode = 'gameover';
        el.gameoverSummary.textContent = 'Final Score: ' + state.score + ' (Best: ' + state.best + ')';
        syncHud();
      } else {
        el.status.textContent = 'Convoy grazed the granite wall! Next convoy approaching.';
        setupConvoy(state.convoy + 1);
      }
    }
  }

  function render() {
    var w = canvas.width;
    var h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    ctx.fillStyle = '#0d1a2c';
    ctx.fillRect(0, 0, w, h);

    // Convoy ETA bar
    var ratio = state.timeMax > 0 ? state.timeLeft / state.timeMax : 0;
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(40, 26, w - 80, 18);
    ctx.fillStyle = ratio < 0.3 ? '#f43f5e' : '#f59e0b';
    ctx.fillRect(40, 26, (w - 80) * ratio, 18);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('CONVOY ETA: ' + state.timeLeft.toFixed(1) + 's', 40, 19);

    // Granite lockwall & 3 vertical beam slots
    ctx.fillStyle = '#334155';
    ctx.fillRect(80, 90, w - 160, 240);
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 3;
    ctx.strokeRect(80, 90, w - 160, 240);

    var xs = [220, w / 2, w - 220];
    for (var i = 0; i < 3; i++) {
      var sx = xs[i];
      var val = state.slots[i];

      // Granite slot recess
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(sx - 38, 108, 76, 204);

      // Oak buffer timber rising into slot
      var beamH = (val / 100) * 196;
      ctx.fillStyle = val >= 100 ? '#10b981' : '#92400e';
      ctx.fillRect(sx - 32, 308 - beamH, 64, beamH);
      ctx.strokeStyle = val >= 100 ? '#34d399' : '#f59e0b';
      ctx.lineWidth = 2;
      ctx.strokeRect(sx - 32, 308 - beamH, 64, beamH);

      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(val + '%', sx, 214);
      ctx.fillText('SLOT ' + (i + 1) + ' [' + (i + 1) + ']', sx, 360);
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

  document.querySelectorAll('[data-slot]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      winchSlot(Number(btn.getAttribute('data-slot')));
    });
  });

  document.addEventListener('keydown', function (event) {
    var k = event.key.toLowerCase();
    if (k === '1' || k === '2' || k === '3') winchSlot(Number(k) - 1);
    else if (k === 'p') togglePause();
    else if (k === 'r') startGame();
  });

  syncHud();
  render();
})();
