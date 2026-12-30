(function () {
  'use strict';

  var STORAGE_KEY = 'arcadeverse:canal-sluice-grease:best';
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
    gate: 1,
    lives: 3,
    grease: 70,
    lift: 0,
    wheelAngle: 0,
    damageCooldown: 0,
    rafId: null,
    lastTs: 0
  };

  function syncHud() {
    el.score.textContent = String(state.score);
    el.best.textContent = String(state.best);
    el.level.textContent = String(state.gate);
    el.lives.textContent = String(state.lives);
    el.overlayStart.classList.toggle('hidden', state.mode !== 'start');
    el.overlayPause.classList.toggle('hidden', state.mode !== 'paused');
    el.overlayGameOver.classList.toggle('hidden', state.mode !== 'gameover');
  }

  function startGame() {
    state.mode = 'playing';
    state.score = 0;
    state.gate = 1;
    state.lives = 3;
    state.grease = 75;
    state.lift = 0;
    state.wheelAngle = 0;
    state.damageCooldown = 0;
    state.lastTs = performance.now();
    el.status.textContent = 'Gate 1 ready. Apply tallow [G] and crank [Space] smoothly.';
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

  function applyTallow() {
    if (state.mode !== 'playing') return;
    state.grease = Math.min(100, state.grease + 28);
    state.score += 5;
    el.status.textContent = 'Applied heavy tallow. Lubrication at ' + Math.round(state.grease) + '%.';
    syncHud();
  }

  function crankGate() {
    if (state.mode !== 'playing') return;
    if (state.grease < 20) {
      if (state.damageCooldown <= 0) {
        state.lives -= 1;
        state.damageCooldown = 0.8;
        el.status.textContent = 'Dry screw friction! Apply tallow [G] before cranking.';
        if (state.lives <= 0) {
          state.mode = 'gameover';
          el.gameoverSummary.textContent = 'Final Score: ' + state.score + ' (Best: ' + state.best + ')';
        }
        syncHud();
      }
      return;
    }

    state.wheelAngle += 0.65;
    state.lift = Math.min(100, state.lift + Math.max(6, 14 - state.gate * 0.6));
    state.grease = Math.max(0, state.grease - (8 + state.gate * 1.4));
    state.score += 15;

    if (state.lift >= 100) {
      state.gate += 1;
      state.lift = 0;
      state.grease = 70;
      state.score += 120 + state.gate * 25;
      if (state.score > state.best) {
        state.best = state.score;
        writeBest(state.best);
      }
      el.status.textContent = 'Gate opened smoothly! Moving to Gate ' + state.gate + '.';
    }
    syncHud();
  }

  function update(dt) {
    if (state.mode !== 'playing') return;
    if (state.damageCooldown > 0) {
      state.damageCooldown = Math.max(0, state.damageCooldown - dt);
    }
    var drain = 2.8 + state.gate * 0.65;
    state.grease = Math.max(0, state.grease - drain * dt);
  }

  function render() {
    var w = canvas.width;
    var h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    ctx.fillStyle = '#0b1822';
    ctx.fillRect(0, 0, w, h);

    // Canal masonry walls
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 290, w, h - 290);
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(0, 320 + state.lift * 0.5, w, h);

    // Rising screw stem
    var stemX = w / 2;
    var stemBottom = 310 - state.lift * 1.3;
    var stemTop = stemBottom - 180;
    ctx.fillStyle = state.grease < 20 ? '#991b1b' : '#475569';
    ctx.fillRect(stemX - 16, stemTop, 32, 180);

    // Screw threads
    for (var ty = stemTop + 12; ty < stemBottom; ty += 16) {
      ctx.fillStyle = state.grease >= 20 ? '#f59e0b' : '#f43f5e';
      ctx.fillRect(stemX - 20, ty, 40, 5);
    }

    // Cast-iron gate slab
    ctx.fillStyle = '#334155';
    ctx.fillRect(stemX - 110, stemBottom, 220, 90);
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 3;
    ctx.strokeRect(stemX - 110, stemBottom, 220, 90);

    // Crank wheel
    ctx.save();
    ctx.translate(stemX, 118);
    ctx.rotate(state.wheelAngle);
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(0, 0, 36, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-36, 0);
    ctx.lineTo(36, 0);
    ctx.moveTo(0, -36);
    ctx.lineTo(0, 36);
    ctx.stroke();
    ctx.restore();

    // Gauges
    drawBar(40, 44, 220, 20, state.grease / 100, state.grease < 20 ? '#f43f5e' : '#f59e0b', 'TALLOW: ' + Math.round(state.grease) + '%');
    drawBar(w - 260, 44, 220, 20, state.lift / 100, '#10b981', 'GATE LIFT: ' + Math.round(state.lift) + '%');
  }

  function drawBar(x, y, bw, bh, ratio, color, label) {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(x, y, bw, bh);
    ctx.fillStyle = color;
    ctx.fillRect(x, y, bw * Math.max(0, Math.min(1, ratio)), bh);
    ctx.strokeStyle = '#475569';
    ctx.strokeRect(x, y, bw, bh);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillText(label, x, y - 8);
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
  document.getElementById('btn-grease').addEventListener('click', applyTallow);
  document.getElementById('btn-crank').addEventListener('click', crankGate);
  document.getElementById('btn-theme').addEventListener('click', function () {
    var isLight = document.documentElement.getAttribute('data-theme') === 'light';
    document.documentElement.setAttribute('data-theme', isLight ? 'dark' : 'light');
  });

  document.addEventListener('keydown', function (event) {
    var k = event.key.toLowerCase();
    if (k === 'g') applyTallow();
    else if (event.code === 'Space') {
      event.preventDefault();
      crankGate();
    } else if (k === 'p') togglePause();
    else if (k === 'r') startGame();
  });

  syncHud();
  render();
})();
