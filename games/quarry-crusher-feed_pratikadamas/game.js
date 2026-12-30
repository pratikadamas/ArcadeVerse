(function () {
  'use strict';

  var STORAGE_KEY = 'arcadeverse:quarry-crusher-feed:best';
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
    shift: 1,
    lives: 3,
    hopper: 55,
    jawPhase: 0,
    scoreTimer: 0,
    rafId: null,
    lastTs: 0
  };

  function syncHud() {
    el.score.textContent = String(state.score);
    el.best.textContent = String(state.best);
    el.level.textContent = String(state.shift);
    el.lives.textContent = String(state.lives);
    el.overlayStart.classList.toggle('hidden', state.mode !== 'start');
    el.overlayPause.classList.toggle('hidden', state.mode !== 'paused');
    el.overlayGameOver.classList.toggle('hidden', state.mode !== 'gameover');
  }

  function startGame() {
    state.mode = 'playing';
    state.score = 0;
    state.shift = 1;
    state.lives = 3;
    state.hopper = 55;
    state.scoreTimer = 0;
    state.lastTs = performance.now();
    el.status.textContent = 'Keep hopper level between 35% and 80% using Light [1] and Heavy [2] loads.';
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

  function dumpLoad(amount) {
    if (state.mode !== 'playing') return;
    state.hopper += amount;
    if (state.hopper >= 100) {
      state.lives -= 1;
      state.hopper = 55;
      el.status.textContent = 'Hopper jammed! Emergency clear reset level to 55%.';
      if (state.lives <= 0) {
        state.mode = 'gameover';
        el.gameoverSummary.textContent = 'Final Score: ' + state.score + ' (Best: ' + state.best + ')';
      }
      syncHud();
    } else {
      el.status.textContent = 'Dumped +' + amount + '% rock. Hopper at ' + Math.round(state.hopper) + '%.';
    }
  }

  function update(dt) {
    if (state.mode !== 'playing') return;
    state.jawPhase += dt * (4 + state.shift * 0.6);

    var drain = 7.5 + state.shift * 1.6;
    state.hopper = Math.max(0, state.hopper - drain * dt);

    if (state.hopper <= 0) {
      state.lives -= 1;
      state.hopper = 55;
      el.status.textContent = 'Hopper ran dry! Standby truck topped up to 55%.';
      if (state.lives <= 0) {
        state.mode = 'gameover';
        el.gameoverSummary.textContent = 'Final Score: ' + state.score + ' (Best: ' + state.best + ')';
      }
      syncHud();
    }

    state.scoreTimer += dt;
    if (state.scoreTimer >= 0.5) {
      state.scoreTimer = 0;
      if (state.hopper >= 35 && state.hopper <= 80) {
        state.score += 20;
        if (state.score >= state.shift * 220) state.shift += 1;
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

    // Hopper trapezoid
    var hx = w / 2;
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.moveTo(hx - 180, 90);
    ctx.lineTo(hx + 180, 90);
    ctx.lineTo(hx + 76, 300);
    ctx.lineTo(hx - 76, 300);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 4;
    ctx.stroke();

    // Optimal green band highlight
    ctx.fillStyle = 'rgba(16, 185, 129, 0.2)';
    ctx.fillRect(hx - 165, 132, 330, 94);

    // Fill level
    var fillY = 300 - (state.hopper / 100) * 210;
    ctx.fillStyle = (state.hopper >= 35 && state.hopper <= 80) ? '#10b981' : '#f43f5e';
    ctx.fillRect(hx - 72, fillY, 144, 300 - fillY);

    // Vibrating jaw crusher plates
    var jawOffset = Math.sin(state.jawPhase) * 6;
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(hx - 82 + jawOffset, 306, 68, 26);
    ctx.fillRect(hx + 14 - jawOffset, 306, 68, 26);

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('HOPPER LEVEL: ' + Math.round(state.hopper) + '%  (TARGET 35%–80%)', hx, 52);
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
  document.getElementById('btn-small').addEventListener('click', function () { dumpLoad(14); });
  document.getElementById('btn-large').addEventListener('click', function () { dumpLoad(28); });
  document.getElementById('btn-theme').addEventListener('click', function () {
    var isLight = document.documentElement.getAttribute('data-theme') === 'light';
    document.documentElement.setAttribute('data-theme', isLight ? 'dark' : 'light');
  });

  document.addEventListener('keydown', function (event) {
    var k = event.key.toLowerCase();
    if (k === '1') dumpLoad(14);
    else if (k === '2') dumpLoad(28);
    else if (k === 'p') togglePause();
    else if (k === 'r') startGame();
  });

  syncHud();
  render();
})();
