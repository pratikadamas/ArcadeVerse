(function () {
  'use strict';

  var STORAGE_KEY = 'arcadeverse:shipyard-bilge-pump:best';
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
    storm: 1,
    lives: 3,
    sump: 35,
    prime: 70,
    scoreTimer: 0,
    rainPhase: 0,
    rafId: null,
    lastTs: 0
  };

  function syncHud() {
    el.score.textContent = String(state.score);
    el.best.textContent = String(state.best);
    el.level.textContent = String(state.storm);
    el.lives.textContent = String(state.lives);
    el.overlayStart.classList.toggle('hidden', state.mode !== 'start');
    el.overlayPause.classList.toggle('hidden', state.mode !== 'paused');
    el.overlayGameOver.classList.toggle('hidden', state.mode !== 'gameover');
  }

  function startGame() {
    state.mode = 'playing';
    state.score = 0;
    state.storm = 1;
    state.lives = 3;
    state.sump = 30;
    state.prime = 75;
    state.scoreTimer = 0;
    state.lastTs = performance.now();
    el.status.textContent = 'Prime [Q] and Pump [Space] to keep the drydock sump below 100%.';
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

  function primeHose() {
    if (state.mode !== 'playing') return;
    state.prime = Math.min(100, state.prime + 26);
    el.status.textContent = 'Suction hose primed (' + Math.round(state.prime) + '%).';
  }

  function pumpSump() {
    if (state.mode !== 'playing') return;
    if (state.prime < 20) {
      el.status.textContent = 'Hose lost prime! Press [Q] to re-prime first.';
      return;
    }
    state.sump = Math.max(0, state.sump - 16);
    state.prime = Math.max(0, state.prime - 10);
    state.score += 15;
    if (state.score > state.best) {
      state.best = state.score;
      writeBest(state.best);
    }
    el.status.textContent = 'Pumped drydock sump down to ' + Math.round(state.sump) + '%.';
    syncHud();
  }

  function update(dt) {
    if (state.mode !== 'playing') return;
    state.rainPhase += dt * 12;

    var inflow = 5.2 + state.storm * 1.4;
    state.sump = Math.min(100, state.sump + inflow * dt);
    state.prime = Math.max(0, state.prime - (3.2 + state.storm * 0.4) * dt);

    if (state.sump >= 100) {
      state.lives -= 1;
      state.sump = 40;
      el.status.textContent = 'Sump overflowed! Backup pump engaged.';
      if (state.lives <= 0) {
        state.mode = 'gameover';
        el.gameoverSummary.textContent = 'Final Score: ' + state.score + ' (Best: ' + state.best + ')';
      }
      syncHud();
    }

    state.scoreTimer += dt;
    if (state.scoreTimer >= 1) {
      state.scoreTimer = 0;
      if (state.sump < 75) {
        state.score += 20;
        if (state.score >= state.storm * 250) state.storm += 1;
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

    ctx.fillStyle = '#0a192b';
    ctx.fillRect(0, 0, w, h);

    // Rain streaks
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.25)';
    ctx.lineWidth = 1.5;
    for (var rx = 20; rx < w; rx += 38) {
      var ry = ((rx * 13 + state.rainPhase * 40) % h);
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 6, ry + 18);
      ctx.stroke();
    }

    // Drydock sump pit
    var pitX = 220;
    var pitY = 120;
    var pitW = 400;
    var pitH = 220;
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(pitX, pitY, pitW, pitH);
    var waterH = (state.sump / 100) * (pitH - 8);
    ctx.fillStyle = state.sump > 75 ? '#f43f5e' : '#0284c7';
    ctx.fillRect(pitX + 4, pitY + pitH - 4 - waterH, pitW - 8, waterH);
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 4;
    ctx.strokeRect(pitX, pitY, pitW, pitH);

    // Suction hose
    ctx.strokeStyle = state.prime >= 20 ? '#f59e0b' : '#f43f5e';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(pitX + 90, pitY + pitH - 18);
    ctx.lineTo(pitX + 90, 74);
    ctx.lineTo(pitX - 60, 74);
    ctx.stroke();

    // Gauges
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SUMP WATER LEVEL: ' + Math.round(state.sump) + '%', w / 2, pitY + pitH + 28);

    ctx.textAlign = 'left';
    ctx.fillStyle = state.prime < 20 ? '#fb7185' : '#fbbf24';
    ctx.fillText('HOSE PRIME: ' + Math.round(state.prime) + '%', 40, 42);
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
  document.getElementById('btn-prime').addEventListener('click', primeHose);
  document.getElementById('btn-pump').addEventListener('click', pumpSump);
  document.getElementById('btn-theme').addEventListener('click', function () {
    var isLight = document.documentElement.getAttribute('data-theme') === 'light';
    document.documentElement.setAttribute('data-theme', isLight ? 'dark' : 'light');
  });

  document.addEventListener('keydown', function (event) {
    var k = event.key.toLowerCase();
    if (k === 'q') primeHose();
    else if (event.code === 'Space') {
      event.preventDefault();
      pumpSump();
    } else if (k === 'p') togglePause();
    else if (k === 'r') startGame();
  });

  syncHud();
  render();
})();
