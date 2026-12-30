(function () {
  'use strict';

  var STORAGE_KEY = 'arcadeverse:harbor-scow-trim:best';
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
    hoppers: [28, 32, 30, 26],
    trimAngle: 0,
    dropTimer: 1.2,
    scoreTimer: 0,
    wavePhase: 0,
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
    state.hoppers = [25, 25, 25, 25];
    state.trimAngle = 0;
    state.dropTimer = 1.0;
    state.scoreTimer = 0;
    state.lastTs = performance.now();
    el.status.textContent = 'Trim heavy hoppers [1-4] to keep the barge level.';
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

  function trimHopper(idx) {
    if (state.mode !== 'playing') return;
    if (state.hoppers[idx] <= 0) return;
    state.hoppers[idx] = Math.max(0, state.hoppers[idx] - 18);
    state.score += 10;
    if (state.score > state.best) {
      state.best = state.score;
      writeBest(state.best);
    }
    el.status.textContent = 'Discharged silt from Hopper ' + (idx + 1) + '.';
    syncHud();
  }

  function computeTrim() {
    var leftMoment = state.hoppers[0] * 1.6 + state.hoppers[1] * 0.6;
    var rightMoment = state.hoppers[3] * 1.6 + state.hoppers[2] * 0.6;
    return (rightMoment - leftMoment) * 0.18;
  }

  function update(dt) {
    if (state.mode !== 'playing') return;

    state.wavePhase += dt * 2.1;
    state.dropTimer -= dt;
    if (state.dropTimer <= 0) {
      var target = Math.floor(Math.random() * 4);
      state.hoppers[target] = Math.min(100, state.hoppers[target] + 10 + state.level * 2);
      state.dropTimer = Math.max(0.45, 1.25 - state.level * 0.08);
    }

    var targetTrim = computeTrim();
    state.trimAngle += (targetTrim - state.trimAngle) * Math.min(1, dt * 4);

    if (Math.abs(state.trimAngle) > 12) {
      state.lives -= 1;
      state.hoppers = [25, 25, 25, 25];
      state.trimAngle = 0;
      el.status.textContent = 'Excessive list! Emergency re-trim applied.';
      if (state.lives <= 0) {
        state.mode = 'gameover';
        el.gameoverSummary.textContent = 'Final Score: ' + state.score + ' (Best: ' + state.best + ')';
      }
      syncHud();
    }

    state.scoreTimer += dt;
    if (state.scoreTimer >= 1) {
      state.scoreTimer = 0;
      state.score += 15;
      if (state.score >= state.level * 220) {
        state.level += 1;
      }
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

    ctx.fillStyle = '#0a1b2a';
    ctx.fillRect(0, 0, w, h);

    // Water
    ctx.fillStyle = '#0369a1';
    ctx.fillRect(0, 265, w, h - 265);

    // Tilted barge hull & 4 hoppers
    ctx.save();
    ctx.translate(w / 2, 240);
    ctx.rotate((state.trimAngle * Math.PI) / 180);

    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.moveTo(-290, 20);
    ctx.lineTo(290, 20);
    ctx.lineTo(255, 65);
    ctx.lineTo(-255, 65);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = Math.abs(state.trimAngle) > 8 ? '#f43f5e' : '#64748b';
    ctx.lineWidth = 3;
    ctx.stroke();

    for (var i = 0; i < 4; i++) {
      var hx = -250 + i * 130;
      var hw = 110;
      var hh = 110;
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(hx, -90, hw, hh);
      var fillH = (state.hoppers[i] / 100) * (hh - 8);
      ctx.fillStyle = state.hoppers[i] > 75 ? '#f43f5e' : '#f59e0b';
      ctx.fillRect(hx + 4, 16 - fillH, hw - 8, fillH);
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 2;
      ctx.strokeRect(hx, -90, hw, hh);

      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(Math.round(state.hoppers[i]) + '%', hx + hw / 2, -30);
      ctx.fillText('[' + (i + 1) + ']', hx + hw / 2, 48);
    }
    ctx.restore();

    // Trim gauge readout
    ctx.fillStyle = Math.abs(state.trimAngle) > 8 ? '#fb7185' : '#7dd3fc';
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('TRIM: ' + state.trimAngle.toFixed(1) + ' deg  (MAX ±12.0 deg)', w / 2, 44);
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

  document.querySelectorAll('[data-hopper]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      trimHopper(Number(btn.getAttribute('data-hopper')));
    });
  });

  document.addEventListener('keydown', function (event) {
    var k = event.key.toLowerCase();
    if (k === '1' || k === '2' || k === '3' || k === '4') trimHopper(Number(k) - 1);
    else if (k === 'p') togglePause();
    else if (k === 'r') startGame();
  });

  syncHud();
  render();
})();
