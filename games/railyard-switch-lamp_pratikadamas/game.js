(function () {
  'use strict';

  var STORAGE_KEY = 'arcadeverse:railyard-switch-lamp:best';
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
    lamps: [0, 0, 0, 0],
    targets: [1, 0, 1, 0],
    timeLeft: 8,
    timeMax: 8,
    rafId: null,
    lastTs: 0
  };

  function setupRound() {
    state.targets = [];
    state.lamps = [];
    var diffs = 0;
    for (var i = 0; i < 4; i++) {
      var t = Math.random() < 0.5 ? 0 : 1;
      var l = Math.random() < 0.5 ? 0 : 1;
      if (t !== l) diffs += 1;
      state.targets.push(t);
      state.lamps.push(l);
    }
    if (diffs === 0) {
      state.lamps[0] = 1 - state.targets[0];
    }
    state.timeMax = Math.max(3.2, 8.5 - state.level * 0.45);
    state.timeLeft = state.timeMax;
    el.status.textContent = 'Level ' + state.level + ': Align all four kerosene lamps to their target aspects.';
    syncHud();
  }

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
    state.lastTs = performance.now();
    setupRound();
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

  function turnLamp(idx) {
    if (state.mode !== 'playing') return;
    state.lamps[idx] = 1 - state.lamps[idx];
    var allMatch = true;
    for (var i = 0; i < 4; i++) {
      if (state.lamps[i] !== state.targets[i]) allMatch = false;
    }
    if (allMatch) {
      state.score += 100 + Math.round(state.timeLeft * 15);
      state.level += 1;
      if (state.score > state.best) {
        state.best = state.score;
        writeBest(state.best);
      }
      el.status.textContent = 'All aspects clear! Next freight approaching.';
      setupRound();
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
        el.status.textContent = 'Freight passed before aspects cleared!';
        setupRound();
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

    // 4 kerosene target lamps
    var spacing = w / 5;
    for (var i = 0; i < 4; i++) {
      var cx = spacing * (i + 1);
      var targetColor = state.targets[i] === 0 ? '#10b981' : '#f59e0b';
      var lampColor = state.lamps[i] === 0 ? '#10b981' : '#f59e0b';
      var matched = state.lamps[i] === state.targets[i];

      // Target badge
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(cx - 52, 76, 104, 34);
      ctx.strokeStyle = targetColor;
      ctx.lineWidth = 2;
      ctx.strokeRect(cx - 52, 76, 104, 34);
      ctx.fillStyle = targetColor;
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('SET: ' + (state.targets[i] === 0 ? 'GREEN' : 'AMBER'), cx, 98);

      // Lamp post
      ctx.fillStyle = '#475569';
      ctx.fillRect(cx - 6, 200, 12, 130);

      // Lamp head
      ctx.beginPath();
      ctx.arc(cx, 195, 44, 0, Math.PI * 2);
      ctx.fillStyle = lampColor;
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = matched ? '#e2e8f0' : '#f43f5e';
      ctx.stroke();

      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.fillText(state.lamps[i] === 0 ? 'GREEN' : 'AMBER', cx, 200);

      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.fillText('LAMP ' + (i + 1) + ' [' + (i + 1) + ']', cx, 355);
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

  document.querySelectorAll('[data-lamp]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      turnLamp(Number(btn.getAttribute('data-lamp')));
    });
  });

  document.addEventListener('keydown', function (event) {
    var k = event.key.toLowerCase();
    if (k === '1' || k === '2' || k === '3' || k === '4') turnLamp(Number(k) - 1);
    else if (k === 'p') togglePause();
    else if (k === 'r') startGame();
  });

  syncHud();
  render();
})();
