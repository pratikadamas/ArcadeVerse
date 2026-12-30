(function () {
  'use strict';

  var STORAGE_KEY = 'arcadeverse:beacon-solar-tilt:best';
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
    season: 1,
    lives: 3,
    rackAngle: 45,
    sunAngle: 45,
    sunPhase: 0,
    battery: 80,
    scoreTimer: 0,
    rafId: null,
    lastTs: 0
  };

  function syncHud() {
    el.score.textContent = String(state.score);
    el.best.textContent = String(state.best);
    el.level.textContent = String(state.season);
    el.lives.textContent = String(state.lives);
    el.overlayStart.classList.toggle('hidden', state.mode !== 'start');
    el.overlayPause.classList.toggle('hidden', state.mode !== 'paused');
    el.overlayGameOver.classList.toggle('hidden', state.mode !== 'gameover');
  }

  function startGame() {
    state.mode = 'playing';
    state.score = 0;
    state.season = 1;
    state.lives = 3;
    state.rackAngle = 45;
    state.sunAngle = 45;
    state.sunPhase = 0;
    state.battery = 80;
    state.scoreTimer = 0;
    state.lastTs = performance.now();
    el.status.textContent = 'Track the moving sun angle with [A/D] or Arrow keys.';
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

  function adjustTilt(delta) {
    if (state.mode !== 'playing') return;
    state.rackAngle = Math.max(15, Math.min(80, state.rackAngle + delta));
  }

  function update(dt) {
    if (state.mode !== 'playing') return;

    state.sunPhase += dt * (0.28 + state.season * 0.06);
    state.sunAngle = 48 + Math.sin(state.sunPhase) * 30;

    var diff = Math.abs(state.rackAngle - state.sunAngle);
    var efficiency = Math.max(0, 1 - diff / 45);
    var chargeRate = efficiency * 26;
    var drainRate = 8 + state.season * 1.4;
    state.battery = Math.max(0, Math.min(100, state.battery + (chargeRate - drainRate) * dt));

    if (state.battery <= 0) {
      state.lives -= 1;
      state.battery = 60;
      el.status.textContent = 'Beacon LED dipped! Backup battery cell engaged.';
      if (state.lives <= 0) {
        state.mode = 'gameover';
        el.gameoverSummary.textContent = 'Final Score: ' + state.score + ' (Best: ' + state.best + ')';
      }
      syncHud();
    }

    state.scoreTimer += dt;
    if (state.scoreTimer >= 0.5) {
      state.scoreTimer = 0;
      if (efficiency > 0.65) {
        state.score += Math.round(efficiency * 20);
      }
      if (state.score >= state.season * 200) {
        state.season += 1;
        el.status.textContent = 'Season ' + state.season + ': Sun shift accelerating!';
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

    ctx.fillStyle = '#0b1829';
    ctx.fillRect(0, 0, w, h);

    // Sun position
    var sunRad = (state.sunAngle * Math.PI) / 180;
    var sunX = w / 2 - Math.cos(sunRad) * 260;
    var sunY = 300 - Math.sin(sunRad) * 220;

    // Sun beam
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.25)';
    ctx.lineWidth = 18;
    ctx.beginPath();
    ctx.moveTo(sunX, sunY);
    ctx.lineTo(w / 2, 290);
    ctx.stroke();

    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(sunX, sunY, 22, 0, Math.PI * 2);
    ctx.fill();

    // Island ground & beacon tower
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 320, w, h - 320);

    ctx.fillStyle = '#475569';
    ctx.fillRect(640, 175, 44, 145);
    ctx.fillStyle = state.battery > 25 ? '#10b981' : '#f43f5e';
    ctx.beginPath();
    ctx.arc(662, 165, 14, 0, Math.PI * 2);
    ctx.fill();

    // Solar rack
    ctx.save();
    ctx.translate(w / 2, 290);
    ctx.rotate(((90 - state.rackAngle) * Math.PI) / 180);
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(-75, -10, 150, 16);
    ctx.strokeStyle = '#7dd3fc';
    ctx.lineWidth = 2;
    ctx.strokeRect(-75, -10, 150, 16);
    ctx.restore();

    ctx.fillStyle = '#64748b';
    ctx.fillRect(w / 2 - 6, 290, 12, 32);

    // Battery bar
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(36, 36, 210, 20);
    ctx.fillStyle = state.battery < 30 ? '#f43f5e' : (state.battery < 60 ? '#f59e0b' : '#10b981');
    ctx.fillRect(36, 36, (state.battery / 100) * 210, 20);
    ctx.strokeStyle = '#475569';
    ctx.strokeRect(36, 36, 210, 20);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillText('BATTERY: ' + Math.round(state.battery) + '%', 36, 28);
    ctx.fillText('SUN: ' + Math.round(state.sunAngle) + ' deg  |  RACK: ' + Math.round(state.rackAngle) + ' deg', 36, 78);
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
  document.getElementById('btn-tilt-left').addEventListener('click', function () { adjustTilt(-6); });
  document.getElementById('btn-tilt-right').addEventListener('click', function () { adjustTilt(6); });
  document.getElementById('btn-theme').addEventListener('click', function () {
    var isLight = document.documentElement.getAttribute('data-theme') === 'light';
    document.documentElement.setAttribute('data-theme', isLight ? 'dark' : 'light');
  });

  document.addEventListener('keydown', function (event) {
    var k = event.key.toLowerCase();
    if (k === 'a' || event.key === 'ArrowLeft') adjustTilt(-5);
    else if (k === 'd' || event.key === 'ArrowRight') adjustTilt(5);
    else if (k === 'p') togglePause();
    else if (k === 'r') startGame();
  });

  syncHud();
  render();
})();
