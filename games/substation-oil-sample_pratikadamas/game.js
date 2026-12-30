(function () {
  'use strict';

  var STORAGE_KEY = 'arcadeverse:substation-oil-sample:best';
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
    round: 1,
    lives: 3,
    bays: [42, 38, 22, 46],
    criticalIndex: 2,
    timeLeft: 8,
    timeMax: 8,
    rafId: null,
    lastTs: 0
  };

  function generateRound() {
    var base = 36 + Math.min(20, state.round * 2);
    var spread = Math.max(4, 14 - Math.floor(state.round / 2));
    var vals = [];
    for (var i = 0; i < 4; i++) {
      vals.push(Math.round(base + Math.random() * spread));
    }
    var lowIdx = Math.floor(Math.random() * 4);
    vals[lowIdx] = Math.max(12, Math.min.apply(null, vals) - (3 + Math.floor(Math.random() * 6)));
    state.bays = vals;
    state.criticalIndex = lowIdx;
    state.timeMax = Math.max(3.5, 8.5 - state.round * 0.35);
    state.timeLeft = state.timeMax;
    el.status.textContent = 'Round ' + state.round + ': Isolate the bay with the lowest dielectric kV reading.';
    syncHud();
  }

  function syncHud() {
    el.score.textContent = String(state.score);
    el.best.textContent = String(state.best);
    el.level.textContent = String(state.round);
    el.lives.textContent = String(state.lives);
    el.overlayStart.classList.toggle('hidden', state.mode !== 'start');
    el.overlayPause.classList.toggle('hidden', state.mode !== 'paused');
    el.overlayGameOver.classList.toggle('hidden', state.mode !== 'gameover');
  }

  function startGame() {
    state.mode = 'playing';
    state.score = 0;
    state.round = 1;
    state.lives = 3;
    state.lastTs = performance.now();
    generateRound();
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

  function selectBay(index) {
    if (state.mode !== 'playing') return;
    if (index === state.criticalIndex) {
      var bonus = Math.round(state.timeLeft * 10);
      state.score += 100 + bonus;
      state.round += 1;
      if (state.score > state.best) {
        state.best = state.score;
        writeBest(state.best);
      }
      generateRound();
    } else {
      state.lives -= 1;
      el.status.textContent = 'Wrong bay! Bay ' + (state.criticalIndex + 1) + ' had the lowest kV reading (' + state.bays[state.criticalIndex] + ' kV).';
      if (state.lives <= 0) {
        state.mode = 'gameover';
        el.gameoverSummary.textContent = 'Final Score: ' + state.score + ' (Best: ' + state.best + ')';
        syncHud();
      } else {
        generateRound();
      }
    }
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
        el.status.textContent = 'Flashover timeout! Next sample round loaded.';
        generateRound();
      }
    }
  }

  function render() {
    var w = canvas.width;
    var h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, h);

    // Timer bar
    var ratio = state.timeMax > 0 ? state.timeLeft / state.timeMax : 0;
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(40, 26, w - 80, 16);
    ctx.fillStyle = ratio < 0.3 ? '#f43f5e' : '#38bdf8';
    ctx.fillRect(40, 26, (w - 80) * ratio, 16);

    // 4 transformer oil sample flasks
    var spacing = w / 5;
    for (var i = 0; i < 4; i++) {
      var cx = spacing * (i + 1);
      var kv = state.bays[i];
      var fillRatio = Math.max(0.18, Math.min(1, kv / 65));

      ctx.fillStyle = '#1e293b';
      ctx.fillRect(cx - 48, 95, 96, 220);
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 3;
      ctx.strokeRect(cx - 48, 95, 96, 220);

      var fillH = 200 * fillRatio;
      ctx.fillStyle = kv < 30 ? '#f43f5e' : (kv < 40 ? '#f59e0b' : '#10b981');
      ctx.fillRect(cx - 42, 309 - fillH, 84, fillH);

      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 20px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(kv + ' kV', cx, 210);

      ctx.fillStyle = '#cbd5e1';
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.fillText('BAY ' + (i + 1) + ' [' + (i + 1) + ']', cx, 344);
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
      selectBay(Number(btn.getAttribute('data-bay')));
    });
  });

  document.addEventListener('keydown', function (event) {
    var k = event.key.toLowerCase();
    if (k === '1' || k === '2' || k === '3' || k === '4') selectBay(Number(k) - 1);
    else if (k === 'p') togglePause();
    else if (k === 'r') startGame();
  });

  syncHud();
  render();
})();
