(function () {
  'use strict';

  var STORAGE_KEY = 'arcadeverse:belfry-louver-tilt:best';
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
    louverAngle: 0,
    wind: 0,
    targetX: 640,
    wave: null,
    rafId: null,
    lastTs: 0
  };

  function setupRound() {
    state.wind = Math.round((Math.random() * 14 - 7) * 10) / 10;
    state.targetX = 500 + Math.random() * 240;
    state.wave = null;
    el.status.textContent = 'Wind ' + (state.wind >= 0 ? '+' : '') + state.wind.toFixed(1) + ' kt. Tilt louvers [W/S] and Ring [Space].';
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
    state.louverAngle = 0;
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

  function tilt(delta) {
    if (state.mode !== 'playing') return;
    state.louverAngle = Math.max(-35, Math.min(35, state.louverAngle + delta));
  }

  function ringBell() {
    if (state.mode !== 'playing' || state.wave) return;
    var vx = 340 + state.louverAngle * 6 + state.wind * 18;
    state.wave = { x: 160, y: 150, vx: vx, vy: 80 };
    el.status.textContent = 'Bell peal launched across the valley...';
  }

  function update(dt) {
    if (state.mode !== 'playing' || !state.wave) return;
    state.wave.x += state.wave.vx * dt;
    state.wave.y += state.wave.vy * dt;
    state.wave.vy += 120 * dt;

    if (state.wave.y >= 340) {
      var dist = Math.abs(state.wave.x - state.targetX);
      if (dist < 62) {
        state.score += 120 + Math.round((62 - dist) * 2);
        state.level += 1;
        if (state.score > state.best) {
          state.best = state.score;
          writeBest(state.best);
        }
        el.status.textContent = 'Crisp peal heard in the village! Next valley wind shifted.';
      } else {
        state.lives -= 1;
        el.status.textContent = 'Peal missed the village marker. Adjust louver angle.';
        if (state.lives <= 0) {
          state.mode = 'gameover';
          el.gameoverSummary.textContent = 'Final Score: ' + state.score + ' (Best: ' + state.best + ')';
          state.wave = null;
          syncHud();
          return;
        }
      }
      setupRound();
    }
  }

  function render() {
    var w = canvas.width;
    var h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    ctx.fillStyle = '#0d1729';
    ctx.fillRect(0, 0, w, h);

    // Valley floor
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 340, w, h - 340);

    // Belfry tower
    ctx.fillStyle = '#334155';
    ctx.fillRect(72, 100, 96, 240);
    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.moveTo(62, 100);
    ctx.lineTo(120, 44);
    ctx.lineTo(178, 100);
    ctx.closePath();
    ctx.fill();

    // Cedar louvers
    ctx.save();
    ctx.translate(158, 150);
    ctx.rotate((state.louverAngle * Math.PI) / 180);
    ctx.fillStyle = '#b45309';
    ctx.fillRect(-10, -28, 18, 56);
    ctx.restore();

    // Village green target
    ctx.fillStyle = 'rgba(16, 185, 129, 0.35)';
    ctx.fillRect(state.targetX - 55, 326, 110, 14);
    ctx.fillStyle = '#10b981';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('VILLAGE TARGET', state.targetX, 318);

    // Peal sound wave
    if (state.wave) {
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(state.wave.x, state.wave.y, 16, -0.7, 0.7);
      ctx.stroke();
    }

    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('LOUVER: ' + state.louverAngle + ' deg  |  WIND: ' + (state.wind >= 0 ? '+' : '') + state.wind.toFixed(1) + ' kt', 220, 38);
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
  document.getElementById('btn-up').addEventListener('click', function () { tilt(5); });
  document.getElementById('btn-down').addEventListener('click', function () { tilt(-5); });
  document.getElementById('btn-ring').addEventListener('click', ringBell);
  document.getElementById('btn-theme').addEventListener('click', function () {
    var isLight = document.documentElement.getAttribute('data-theme') === 'light';
    document.documentElement.setAttribute('data-theme', isLight ? 'dark' : 'light');
  });

  document.addEventListener('keydown', function (event) {
    var k = event.key.toLowerCase();
    if (k === 'w' || event.key === 'ArrowUp') tilt(5);
    else if (k === 's' || event.key === 'ArrowDown') tilt(-5);
    else if (event.code === 'Space') {
      event.preventDefault();
      ringBell();
    } else if (k === 'p') togglePause();
    else if (k === 'r') startGame();
  });

  syncHud();
  render();
})();
