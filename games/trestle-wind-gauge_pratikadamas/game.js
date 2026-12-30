(function () {
  'use strict';

  var STORAGE_KEY = 'arcadeverse:trestle-wind-gauge:best';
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
    btnSignal: document.getElementById('btn-signal')
  };

  function readBest() {
    try {
      var val = Number(window.localStorage.getItem(STORAGE_KEY));
      return Number.isFinite(val) && val > 0 ? val : 0;
    } catch (err) {
      return 0;
    }
  }

  function writeBest(score) {
    try {
      window.localStorage.setItem(STORAGE_KEY, String(score));
    } catch (err) {
      // Ignore storage errors in private mode
    }
  }

  var state = {
    mode: 'start',
    score: 0,
    best: readBest(),
    level: 1,
    lives: 3,
    haltActive: false,
    windSpeed: 18,
    windTarget: 18,
    windLimit: 45,
    windTimer: 2,
    gustActive: false,
    gustPhase: 0,
    trainX: 40,
    trainSpeed: 95,
    trainCrossed: 0,
    damageCooldown: 0,
    particles: [],
    rafId: null,
    lastTs: 0
  };

  function initParticles() {
    state.particles = [];
    for (var i = 0; i < 42; i++) {
      state.particles.push({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        len: 12 + Math.random() * 24,
        speed: 0.6 + Math.random() * 0.9
      });
    }
  }

  function syncHud() {
    el.score.textContent = String(state.score);
    el.best.textContent = String(state.best);
    el.level.textContent = String(state.level);
    el.lives.textContent = String(state.lives);
    el.overlayStart.classList.toggle('hidden', state.mode !== 'start');
    el.overlayPause.classList.toggle('hidden', state.mode !== 'paused');
    el.overlayGameOver.classList.toggle('hidden', state.mode !== 'gameover');
    el.btnSignal.textContent = state.haltActive
      ? 'HALT ACTIVE - RELEASE [Space]'
      : 'HOLD / HALT SIGNAL [Space]';
  }

  function startGame() {
    state.mode = 'playing';
    state.score = 0;
    state.level = 1;
    state.lives = 3;
    state.haltActive = false;
    state.windSpeed = 18;
    state.windTarget = 20;
    state.windLimit = 45;
    state.windTimer = 1.8;
    state.gustActive = false;
    state.trainX = -140;
    state.trainSpeed = 105;
    state.trainCrossed = 0;
    state.damageCooldown = 0;
    state.lastTs = performance.now();
    el.status.textContent = 'Shift started. Halt freight whenever wind exceeds 45 kt.';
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

  function setHalt(active) {
    if (state.mode !== 'playing') return;
    state.haltActive = Boolean(active);
    syncHud();
  }

  function update(dt) {
    if (state.mode !== 'playing') return;

    state.gustPhase += dt * (2 + state.windSpeed * 0.14);
    state.windTimer -= dt;
    if (state.windTimer <= 0) {
      var gustChance = Math.min(0.65, 0.28 + state.level * 0.05);
      if (Math.random() < gustChance) {
        state.windTarget = 48 + Math.random() * (18 + state.level * 3);
        state.windTimer = 1.4 + Math.random() * 1.1;
      } else {
        state.windTarget = 12 + Math.random() * 24;
        state.windTimer = 1.8 + Math.random() * 1.5;
      }
    }

    state.windSpeed += (state.windTarget - state.windSpeed) * Math.min(1, dt * 2.4);
    state.gustActive = state.windSpeed > state.windLimit;

    if (state.damageCooldown > 0) {
      state.damageCooldown = Math.max(0, state.damageCooldown - dt);
    }

    var onTrestle = state.trainX + 120 > 180 && state.trainX < 720;
    if (!state.haltActive) {
      state.trainX += state.trainSpeed * dt;
      if (onTrestle && state.gustActive && state.damageCooldown <= 0) {
        state.lives -= 1;
        state.damageCooldown = 1.4;
        el.status.textContent = 'Gust strike! Freight rocked on the trestle. Hold Space to halt during red gusts.';
        if (state.lives <= 0) {
          state.mode = 'gameover';
          if (state.score > state.best) {
            state.best = state.score;
            writeBest(state.best);
          }
          el.gameoverSummary.textContent = 'Final Score: ' + state.score + ' (Best: ' + state.best + ')';
        }
        syncHud();
      }
    } else if (state.gustActive && onTrestle) {
      state.score += Math.round(dt * 15);
    }

    if (state.trainX > canvas.width + 40) {
      state.trainX = -150;
      state.trainCrossed += 1;
      state.score += 100 + state.level * 20;
      if (state.trainCrossed % 2 === 0) {
        state.level += 1;
        state.trainSpeed = Math.min(220, 105 + state.level * 16);
      }
      if (state.score > state.best) {
        state.best = state.score;
        writeBest(state.best);
      }
      el.status.textContent = 'Freight cleared safely! Level ' + state.level + '.';
      syncHud();
    }

    for (var i = 0; i < state.particles.length; i++) {
      var p = state.particles[i];
      p.x -= (state.windSpeed * 5.2 + 40) * p.speed * dt;
      if (p.x + p.len < 0) {
        p.x = canvas.width + Math.random() * 40;
        p.y = Math.random() * canvas.height;
      }
    }
  }

  function drawAnemometer(x, y, label) {
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, 54);
    ctx.stroke();

    ctx.rotate(state.gustPhase);
    for (var i = 0; i < 3; i++) {
      ctx.rotate((Math.PI * 2) / 3);
      ctx.strokeStyle = state.gustActive ? '#f43f5e' : '#38bdf8';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(18, 0);
      ctx.stroke();
      ctx.fillStyle = state.gustActive ? '#fb7185' : '#7dd3fc';
      ctx.beginPath();
      ctx.arc(18, 0, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText(label, x - 20, y + 72);
  }

  function render() {
    var w = canvas.width;
    var h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    var skyGrad = ctx.createLinearGradient(0, 0, 0, h);
    skyGrad.addColorStop(0, state.gustActive ? '#2d1323' : '#0f172a');
    skyGrad.addColorStop(1, '#1e293b');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = state.gustActive ? 'rgba(244,63,94,0.38)' : 'rgba(148,163,184,0.28)';
    ctx.lineWidth = 2;
    for (var i = 0; i < state.particles.length; i++) {
      var p = state.particles[i];
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + p.len, p.y);
      ctx.stroke();
    }

    drawAnemometer(160, 120, 'Ridge A');
    drawAnemometer(450, 96, 'Ridge B');
    drawAnemometer(740, 120, 'Ridge C');

    ctx.fillStyle = '#334155';
    ctx.fillRect(0, 315, 190, h - 315);
    ctx.fillRect(710, 315, w - 710, h - 315);

    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 5;
    for (var tx = 200; tx <= 700; tx += 50) {
      ctx.beginPath();
      ctx.moveTo(tx, 315);
      ctx.lineTo(tx, h);
      ctx.stroke();
    }

    ctx.fillStyle = '#64748b';
    ctx.fillRect(0, 305, w, 12);

    ctx.fillStyle = state.haltActive ? '#f43f5e' : '#10b981';
    ctx.beginPath();
    ctx.arc(170, 275, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(168, 285, 4, 22);

    ctx.fillStyle = state.haltActive ? '#f59e0b' : '#38bdf8';
    ctx.fillRect(state.trainX, 275, 120, 30);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(state.trainX + 12, 282, 28, 12);
    ctx.fillRect(state.trainX + 52, 282, 28, 12);
    ctx.fillRect(state.trainX + 90, 282, 20, 12);

    var meterW = 240;
    var meterX = w / 2 - meterW / 2;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(meterX, 24, meterW, 22);
    var ratio = Math.min(1, state.windSpeed / 70);
    ctx.fillStyle = state.gustActive ? '#f43f5e' : '#10b981';
    ctx.fillRect(meterX, 24, meterW * ratio, 22);
    var limitX = meterX + meterW * (state.windLimit / 70);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(limitX - 1, 20, 3, 30);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText('WIND: ' + Math.round(state.windSpeed) + ' kt  (LIMIT ' + state.windLimit + ' kt)', meterX + 20, 62);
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

  el.btnSignal.addEventListener('pointerdown', function () { setHalt(true); });
  el.btnSignal.addEventListener('pointerup', function () { setHalt(false); });
  el.btnSignal.addEventListener('pointerleave', function () { setHalt(false); });
  canvas.addEventListener('pointerdown', function () { setHalt(true); });
  canvas.addEventListener('pointerup', function () { setHalt(false); });

  document.addEventListener('keydown', function (event) {
    if (event.code === 'Space') {
      event.preventDefault();
      setHalt(true);
    } else if (event.key.toLowerCase() === 'p') {
      togglePause();
    } else if (event.key.toLowerCase() === 'r') {
      startGame();
    }
  });

  document.addEventListener('keyup', function (event) {
    if (event.code === 'Space') {
      setHalt(false);
    }
  });

  initParticles();
  syncHud();
  render();
})();
