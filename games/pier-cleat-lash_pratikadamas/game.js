(function () {
  'use strict';

  var STORAGE_KEY = 'arcadeverse:pier-cleat-lash:best';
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
    combo: 0,
    phase: 0,
    turns: 0,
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
    state.combo = 0;
    state.phase = 0;
    state.turns = 0;
    state.lastTs = performance.now();
    el.status.textContent = 'Throw hitches [Space] as the marker hits the amber horn targets.';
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

  function throwHitch() {
    if (state.mode !== 'playing') return;
    var marker = Math.sin(state.phase);
    var distLeft = Math.abs(marker - -0.78);
    var distRight = Math.abs(marker - 0.78);
    var hit = distLeft < 0.24 || distRight < 0.24;

    if (hit) {
      state.combo += 1;
      state.turns += 1;
      state.score += 50 + state.combo * 10;
      if (state.turns % 5 === 0) {
        state.level += 1;
      }
      if (state.score > state.best) {
        state.best = state.score;
        writeBest(state.best);
      }
      el.status.textContent = 'Clean hitch! Combo x' + state.combo + '.';
    } else {
      state.combo = 0;
      state.lives -= 1;
      el.status.textContent = 'Missed the cleat horn! Watch the rhythm.';
      if (state.lives <= 0) {
        state.mode = 'gameover';
        el.gameoverSummary.textContent = 'Final Score: ' + state.score + ' (Best: ' + state.best + ')';
      }
    }
    syncHud();
  }

  function update(dt) {
    if (state.mode !== 'playing') return;
    state.phase += dt * (2.2 + state.level * 0.35);
  }

  function render() {
    var w = canvas.width;
    var h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    ctx.fillStyle = '#0b1829';
    ctx.fillRect(0, 0, w, h);

    // Timber pier planks
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 260, w, h - 260);

    // Cast-iron mooring cleat
    ctx.fillStyle = '#475569';
    ctx.fillRect(w / 2 - 42, 224, 84, 38);
    ctx.fillStyle = '#64748b';
    ctx.beginPath();
    ctx.roundRect(w / 2 - 190, 178, 380, 50, 24);
    ctx.fill();

    // Rhythm track bar
    var trackX = w / 2 - 260;
    var trackW = 520;
    var trackY = 92;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(trackX, trackY, trackW, 28);
    ctx.strokeStyle = '#334155';
    ctx.strokeRect(trackX, trackY, trackW, 28);

    // Target horn zones
    var leftZoneX = w / 2 + -0.78 * 240;
    var rightZoneX = w / 2 + 0.78 * 240;
    ctx.fillStyle = 'rgba(245, 158, 11, 0.35)';
    ctx.fillRect(leftZoneX - 28, trackY + 2, 56, 24);
    ctx.fillRect(rightZoneX - 28, trackY + 2, 56, 24);

    // Swinging rope marker
    var mx = w / 2 + Math.sin(state.phase) * 240;
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(mx, trackY + 14, 14, 0, Math.PI * 2);
    ctx.fill();

    // Rope coil indicator
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(w / 2, 203, 95, 22, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('COMBO: x' + state.combo + '   |   HITCHES: ' + state.turns, w / 2, 54);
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
  document.getElementById('btn-lash').addEventListener('click', throwHitch);
  document.getElementById('btn-theme').addEventListener('click', function () {
    var isLight = document.documentElement.getAttribute('data-theme') === 'light';
    document.documentElement.setAttribute('data-theme', isLight ? 'dark' : 'light');
  });

  document.addEventListener('keydown', function (event) {
    var k = event.key.toLowerCase();
    if (event.code === 'Space') {
      event.preventDefault();
      throwHitch();
    } else if (k === 'p') togglePause();
    else if (k === 'r') startGame();
  });

  syncHud();
  render();
})();
