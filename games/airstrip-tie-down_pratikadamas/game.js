(function () {
  'use strict';

  var STORAGE_KEY = 'arcadeverse:airstrip-tie-down:best';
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
    squall: 1,
    lives: 3,
    anchors: [0, 0, 0],
    timeLeft: 10,
    timeMax: 10,
    rafId: null,
    lastTs: 0
  };

  function setupSquall(num) {
    state.squall = num;
    state.anchors = [
      Math.floor(Math.random() * 20),
      Math.floor(Math.random() * 20),
      Math.floor(Math.random() * 20)
    ];
    state.timeMax = Math.max(4.0, 10.5 - num * 0.65);
    state.timeLeft = state.timeMax;
    el.status.textContent = 'Squall #' + num + ' inbound! Tighten all three anchors [1-3] to 100%.';
    syncHud();
  }

  function syncHud() {
    el.score.textContent = String(state.score);
    el.best.textContent = String(state.best);
    el.level.textContent = String(state.squall);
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
    setupSquall(1);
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

  function tightenAnchor(idx) {
    if (state.mode !== 'playing') return;
    if (state.anchors[idx] >= 100) return;
    state.anchors[idx] = Math.min(100, state.anchors[idx] + 22);
    state.score += 10;

    if (state.anchors[0] >= 100 && state.anchors[1] >= 100 && state.anchors[2] >= 100) {
      state.score += 100 + Math.round(state.timeLeft * 15);
      if (state.score > state.best) {
        state.best = state.score;
        writeBest(state.best);
      }
      el.status.textContent = 'All ropes secured! Aircraft weathered Squall #' + state.squall + '.';
      setupSquall(state.squall + 1);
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
        el.status.textContent = 'Squall struck before tie-down completed!';
        setupSquall(state.squall + 1);
      }
    }
  }

  function render() {
    var w = canvas.width;
    var h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    ctx.fillStyle = '#0f1f30';
    ctx.fillRect(0, 0, w, h);

    // Squall countdown bar
    var ratio = state.timeMax > 0 ? state.timeLeft / state.timeMax : 0;
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(40, 26, w - 80, 18);
    ctx.fillStyle = ratio < 0.3 ? '#f43f5e' : '#f59e0b';
    ctx.fillRect(40, 26, (w - 80) * ratio, 18);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('SQUALL ETA: ' + state.timeLeft.toFixed(1) + 's', 40, 19);

    // Top-down light aircraft silhouette
    var cx = w / 2;
    var cy = 190;
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(cx - 190, cy - 16, 380, 32);
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.ellipse(cx, cy, 22, 92, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(cx - 46, cy + 68, 92, 16);

    // Anchor gauges
    var labels = ['LEFT WING [1]', 'TAIL [2]', 'RIGHT WING [3]'];
    var xs = [180, w / 2, w - 180];
    for (var i = 0; i < 3; i++) {
      var ax = xs[i];
      var ay = 325;
      var val = state.anchors[i];
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(ax - 70, ay, 140, 24);
      ctx.fillStyle = val >= 100 ? '#10b981' : '#38bdf8';
      ctx.fillRect(ax - 70, ay, (val / 100) * 140, 24);
      ctx.strokeStyle = '#64748b';
      ctx.strokeRect(ax - 70, ay, 140, 24);
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(labels[i] + ' ' + val + '%', ax, ay - 8);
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

  document.querySelectorAll('[data-anchor]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      tightenAnchor(Number(btn.getAttribute('data-anchor')));
    });
  });

  document.addEventListener('keydown', function (event) {
    var k = event.key.toLowerCase();
    if (k === '1' || k === '2' || k === '3') tightenAnchor(Number(k) - 1);
    else if (k === 'p') togglePause();
    else if (k === 'r') startGame();
  });

  syncHud();
  render();
})();
