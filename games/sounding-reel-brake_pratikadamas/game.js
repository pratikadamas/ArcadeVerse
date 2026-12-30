(function () {
  'use strict';

  var STORAGE_KEY = 'arcadeverse:sounding-reel-brake:best';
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
    gameoverSummary: document.getElementById('gameover-summary'),
    btnBrake: document.getElementById('btn-brake')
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
    sample: 1,
    lives: 3,
    depth: 100,
    tension: 25,
    braking: false,
    drumAngle: 0,
    wavePhase: 0,
    swellSurge: false,
    surgeTimer: 1.8,
    rafId: null,
    lastTs: 0
  };

  function syncHud() {
    el.score.textContent = String(state.score);
    el.best.textContent = String(state.best);
    el.level.textContent = String(state.sample);
    el.lives.textContent = String(state.lives);
    el.overlayStart.classList.toggle('hidden', state.mode !== 'start');
    el.overlayPause.classList.toggle('hidden', state.mode !== 'paused');
    el.overlayGameOver.classList.toggle('hidden', state.mode !== 'gameover');
    el.btnBrake.textContent = state.braking
      ? 'BRAKE ENGAGED - RELEASE [Space]'
      : 'HOLD BRAKE [Space]';
  }

  function startGame() {
    state.mode = 'playing';
    state.score = 0;
    state.sample = 1;
    state.lives = 3;
    state.depth = 100;
    state.tension = 22;
    state.braking = false;
    state.swellSurge = false;
    state.surgeTimer = 1.6;
    state.lastTs = performance.now();
    el.status.textContent = 'Sample #1 on the wire. Feather the brake when swell pushes tension red.';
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

  function setBrake(active) {
    if (state.mode !== 'playing') return;
    state.braking = Boolean(active);
    syncHud();
  }

  function update(dt) {
    if (state.mode !== 'playing') return;

    state.wavePhase += dt * (2.2 + state.sample * 0.25);
    state.surgeTimer -= dt;
    if (state.surgeTimer <= 0) {
      state.swellSurge = !state.swellSurge;
      state.surgeTimer = state.swellSurge
        ? 0.9 + Math.random() * 0.8
        : 1.4 + Math.random() * 1.1;
      el.status.textContent = state.swellSurge
        ? 'Swell surge! Hold Space to feather the brass drum brake!'
        : 'Swell easing. Release brake to haul sample upward.';
    }

    if (state.braking) {
      state.tension = Math.max(10, state.tension - 46 * dt);
      state.drumAngle -= dt * 0.4;
    } else {
      var haulSpeed = 12 + state.sample * 1.2;
      state.depth = Math.max(0, state.depth - haulSpeed * dt);
      state.drumAngle += dt * 2.8;
      var tensionRise = state.swellSurge ? (38 + state.sample * 4) : 14;
      state.tension = Math.min(100, state.tension + tensionRise * dt);
    }

    if (state.tension >= 100) {
      state.lives -= 1;
      state.tension = 30;
      state.braking = false;
      el.status.textContent = 'Wire snapped under peak swell! Backup line rigged.';
      if (state.lives <= 0) {
        state.mode = 'gameover';
        el.gameoverSummary.textContent = 'Final Score: ' + state.score + ' (Best: ' + state.best + ')';
      }
      syncHud();
    }

    if (state.depth <= 0) {
      state.score += 150 + state.sample * 30;
      state.sample += 1;
      state.depth = 100;
      state.tension = 22;
      if (state.score > state.best) {
        state.best = state.score;
        writeBest(state.best);
      }
      el.status.textContent = 'Grab sample recovered! Deploying for Sample #' + state.sample + '.';
      syncHud();
    }
  }

  function render() {
    var w = canvas.width;
    var h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Sky & ocean
    ctx.fillStyle = '#0c1f33';
    ctx.fillRect(0, 0, w, 145);
    var seaGrad = ctx.createLinearGradient(0, 145, 0, h);
    seaGrad.addColorStop(0, state.swellSurge ? '#1e3a5f' : '#0b3556');
    seaGrad.addColorStop(1, '#04111d');
    ctx.fillStyle = seaGrad;
    ctx.fillRect(0, 145, w, h - 145);

    // Wave line
    ctx.strokeStyle = state.swellSurge ? '#f43f5e' : '#38bdf8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (var x = 0; x <= w; x += 18) {
      var wy = 145 + Math.sin(x * 0.025 + state.wavePhase) * (state.swellSurge ? 12 : 4);
      if (x === 0) ctx.moveTo(x, wy);
      else ctx.lineTo(x, wy);
    }
    ctx.stroke();

    // Vessel deck & brass drum
    ctx.fillStyle = '#334155';
    ctx.fillRect(240, 108, 360, 28);
    var drumX = 420;
    var drumY = 82;
    ctx.save();
    ctx.translate(drumX, drumY);
    ctx.rotate(state.drumAngle);
    ctx.fillStyle = state.braking ? '#f43f5e' : '#f59e0b';
    ctx.beginPath();
    ctx.arc(0, 0, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-26, 0);
    ctx.lineTo(26, 0);
    ctx.moveTo(0, -26);
    ctx.lineTo(0, 26);
    ctx.stroke();
    ctx.restore();

    // Sounding wire & grab sample
    var sampleY = 145 + (state.depth / 100) * (h - 190);
    ctx.strokeStyle = state.tension > 75 ? '#f43f5e' : '#e2e8f0';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(drumX, drumY + 26);
    ctx.lineTo(drumX, sampleY);
    ctx.stroke();

    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(drumX - 18, sampleY, 36, 22);
    ctx.strokeStyle = '#f59e0b';
    ctx.strokeRect(drumX - 18, sampleY, 36, 22);

    // Tension bar
    var bx = 36;
    var by = 38;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(bx, by, 210, 20);
    ctx.fillStyle = state.tension > 75 ? '#f43f5e' : (state.tension > 50 ? '#f59e0b' : '#10b981');
    ctx.fillRect(bx, by, (state.tension / 100) * 210, 20);
    ctx.strokeStyle = '#475569';
    ctx.strokeRect(bx, by, 210, 20);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillText('WIRE TENSION: ' + Math.round(state.tension) + '%', bx, by - 8);

    // Depth readout
    ctx.fillStyle = '#38bdf8';
    ctx.fillText('DEPTH: ' + Math.round(state.depth) + 'm', w - 140, 52);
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

  el.btnBrake.addEventListener('pointerdown', function () { setBrake(true); });
  el.btnBrake.addEventListener('pointerup', function () { setBrake(false); });
  el.btnBrake.addEventListener('pointerleave', function () { setBrake(false); });
  canvas.addEventListener('pointerdown', function () { setBrake(true); });
  canvas.addEventListener('pointerup', function () { setBrake(false); });

  document.addEventListener('keydown', function (event) {
    if (event.code === 'Space') {
      event.preventDefault();
      setBrake(true);
    } else if (event.key.toLowerCase() === 'p') togglePause();
    else if (event.key.toLowerCase() === 'r') startGame();
  });

  document.addEventListener('keyup', function (event) {
    if (event.code === 'Space') setBrake(false);
  });

  syncHud();
  render();
})();
