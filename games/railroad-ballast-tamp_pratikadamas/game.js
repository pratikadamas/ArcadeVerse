(function () {
  'use strict';

  var STORAGE_KEY = 'arcadeverse:railroad-ballast-tamp:best';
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
    tiesPacked: 0,
    combo: 0,
    phase: 0,
    flash: 0,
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
    state.tiesPacked = 0;
    state.combo = 0;
    state.phase = 0;
    state.flash = 0;
    state.lastTs = performance.now();
    el.status.textContent = 'Tamp [Space] when the cadence needle crosses the green zone.';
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

  function tampTie() {
    if (state.mode !== 'playing') return;
    var pos = Math.sin(state.phase);
    var dist = Math.abs(pos);
    state.flash = 0.25;

    if (dist < 0.25) {
      state.combo += 1;
      state.tiesPacked += 1;
      state.score += 60 + state.combo * 12;
      if (state.tiesPacked % 5 === 0) state.level += 1;
      if (state.score > state.best) {
        state.best = state.score;
        writeBest(state.best);
      }
      el.status.textContent = 'Solid pack! Tie #' + state.tiesPacked + ' locked (Combo x' + state.combo + ').';
    } else {
      state.combo = 0;
      state.lives -= 1;
      el.status.textContent = 'Off-beat strike! Watch the cadence needle.';
      if (state.lives <= 0) {
        state.mode = 'gameover';
        el.gameoverSummary.textContent = 'Final Score: ' + state.score + ' (Best: ' + state.best + ')';
      }
    }
    syncHud();
  }

  function update(dt) {
    if (state.mode !== 'playing') return;
    state.phase += dt * (2.4 + state.level * 0.35);
    if (state.flash > 0) state.flash = Math.max(0, state.flash - dt);
  }

  function render() {
    var w = canvas.width;
    var h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, h);

    // Crushed granite ballast bed
    ctx.fillStyle = '#334155';
    ctx.fillRect(0, 220, w, h - 220);

    // Wooden railroad ties
    for (var i = 0; i < 7; i++) {
      var tx = 65 + i * 112;
      ctx.fillStyle = i === 3 ? (state.flash > 0 ? '#10b981' : '#92400e') : '#78350f';
      ctx.fillRect(tx, 250, 56, 95);
    }

    // Steel rails
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(0, 268, w, 10);
    ctx.fillRect(0, 318, w, 10);

    // Vibrating tamper head above active tie
    var headY = 175 + (state.flash > 0 ? 45 : 0);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(w / 2 - 46, headY, 92, 24);
    ctx.fillStyle = '#64748b';
    ctx.fillRect(w / 2 - 12, headY - 40, 24, 40);

    // Cadence meter bar
    var barX = w / 2 - 240;
    var barW = 480;
    var barY = 72;
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(barX, barY, barW, 28);
    ctx.fillStyle = 'rgba(16, 185, 129, 0.45)';
    ctx.fillRect(w / 2 - 60, barY + 2, 120, 24);
    ctx.strokeStyle = '#475569';
    ctx.strokeRect(barX, barY, barW, 28);

    var nx = w / 2 + Math.sin(state.phase) * 220;
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(nx - 6, barY - 6, 12, 40);

    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('TIES PACKED: ' + state.tiesPacked + '   |   COMBO: x' + state.combo, w / 2, 42);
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
  document.getElementById('btn-tamp').addEventListener('click', tampTie);
  document.getElementById('btn-theme').addEventListener('click', function () {
    var isLight = document.documentElement.getAttribute('data-theme') === 'light';
    document.documentElement.setAttribute('data-theme', isLight ? 'dark' : 'light');
  });

  document.addEventListener('keydown', function (event) {
    var k = event.key.toLowerCase();
    if (event.code === 'Space') {
      event.preventDefault();
      tampTie();
    } else if (k === 'p') togglePause();
    else if (k === 'r') startGame();
  });

  syncHud();
  render();
})();
