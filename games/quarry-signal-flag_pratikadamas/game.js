(function () {
  'use strict';

  var STORAGE_KEY = 'arcadeverse:quarry-signal-flag:best';
  var canvas = document.getElementById('game-canvas');
  var ctx = canvas.getContext('2d');

  var FLAG_COLORS = ['#f59e0b', '#f43f5e', '#38bdf8', '#10b981'];
  var FLAG_NAMES = ['Amber Ridge', 'Crimson Cut', 'Cyan Gate', 'Emerald Rim'];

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
    phase: 'showing',
    score: 0,
    best: readBest(),
    round: 1,
    lives: 3,
    sequence: [],
    inputIndex: 0,
    showIndex: 0,
    showTimer: 0,
    flagHeight: [0, 0, 0, 0],
    activeFlag: -1,
    activeTimer: 0,
    rafId: null,
    lastTs: 0
  };

  function syncHud() {
    el.score.textContent = String(state.score);
    el.best.textContent = String(state.best);
    el.level.textContent = String(state.round);
    el.lives.textContent = String(state.lives);
    el.overlayStart.classList.toggle('hidden', state.mode !== 'start');
    el.overlayPause.classList.toggle('hidden', state.mode !== 'paused');
    el.overlayGameOver.classList.toggle('hidden', state.mode !== 'gameover');
  }

  function startRound(resetSequence) {
    if (resetSequence) {
      state.sequence = [];
    }
    state.sequence.push(Math.floor(Math.random() * 4));
    state.phase = 'showing';
    state.showIndex = 0;
    state.showTimer = 0.55;
    state.inputIndex = 0;
    el.status.textContent = 'Watch round ' + state.round + ' sequence (' + state.sequence.length + ' signal(s))...';
    syncHud();
  }

  function startGame() {
    state.mode = 'playing';
    state.score = 0;
    state.round = 1;
    state.lives = 3;
    state.flagHeight = [0, 0, 0, 0];
    state.activeFlag = -1;
    state.lastTs = performance.now();
    startRound(true);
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

  function raiseFlag(index) {
    state.activeFlag = index;
    state.activeTimer = 0.42;
    state.flagHeight[index] = 1;
  }

  function handlePlayerFlag(index) {
    if (state.mode !== 'playing' || state.phase !== 'input') return;
    raiseFlag(index);

    if (state.sequence[state.inputIndex] === index) {
      state.inputIndex += 1;
      state.score += 25;
      if (state.inputIndex >= state.sequence.length) {
        state.round += 1;
        state.score += 50 + state.round * 15;
        if (state.score > state.best) {
          state.best = state.score;
          writeBest(state.best);
        }
        el.status.textContent = 'Clearance confirmed! Preparing next sequence...';
        startRound(false);
        return;
      }
      el.status.textContent = 'Raised ' + FLAG_NAMES[index] + ' (' + state.inputIndex + '/' + state.sequence.length + ').';
      syncHud();
    } else {
      state.lives -= 1;
      if (state.lives <= 0) {
        state.mode = 'gameover';
        el.gameoverSummary.textContent = 'Final Score: ' + state.score + ' (Best: ' + state.best + ')';
      } else {
        state.phase = 'showing';
        state.showIndex = 0;
        state.showTimer = 0.7;
        state.inputIndex = 0;
        el.status.textContent = 'Wrong pennant! Watch the sequence again.';
      }
      syncHud();
    }
  }

  function update(dt) {
    if (state.mode !== 'playing') return;

    for (var i = 0; i < 4; i++) {
      var target = i === state.activeFlag && state.activeTimer > 0 ? 1 : 0;
      state.flagHeight[i] += (target - state.flagHeight[i]) * Math.min(1, dt * 10);
    }

    if (state.activeTimer > 0) {
      state.activeTimer = Math.max(0, state.activeTimer - dt);
      if (state.activeTimer === 0) state.activeFlag = -1;
    }

    if (state.phase === 'showing') {
      state.showTimer -= dt;
      if (state.showTimer <= 0) {
        if (state.showIndex < state.sequence.length) {
          raiseFlag(state.sequence[state.showIndex]);
          state.showIndex += 1;
          state.showTimer = Math.max(0.45, 0.78 - state.round * 0.03);
        } else {
          state.phase = 'input';
          el.status.textContent = 'Your turn! Repeat the ' + state.sequence.length + '-flag sequence.';
        }
      }
    }
  }

  function render() {
    var w = canvas.width;
    var h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, h);

    // Quarry ridge horizon
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(0, 290);
    ctx.lineTo(180, 240);
    ctx.lineTo(420, 275);
    ctx.lineTo(660, 235);
    ctx.lineTo(w, 295);
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();

    // Flagpoles
    var spacing = w / 5;
    for (var i = 0; i < 4; i++) {
      var x = spacing * (i + 1);
      var baseY = 335;
      var topY = 95;
      var lift = state.flagHeight[i];
      var fy = baseY - 38 - lift * (baseY - topY - 48);

      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(x, baseY);
      ctx.lineTo(x, topY);
      ctx.stroke();

      ctx.fillStyle = FLAG_COLORS[i];
      ctx.globalAlpha = 0.45 + lift * 0.55;
      ctx.beginPath();
      ctx.moveTo(x + 2, fy);
      ctx.lineTo(x + 76, fy + 16);
      ctx.lineTo(x + 2, fy + 34);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;

      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('[' + (i + 1) + '] ' + FLAG_NAMES[i], x, baseY + 28);
    }

    ctx.fillStyle = state.phase === 'showing' ? '#f59e0b' : '#38bdf8';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      state.mode === 'playing'
        ? (state.phase === 'showing' ? 'OBSERVE CLEARANCE SEQUENCE' : 'YOUR TURN: RAISE PENNANTS')
        : 'QUARRY BLAST PERIMETER',
      w / 2,
      40
    );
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

  document.querySelectorAll('[data-flag]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      handlePlayerFlag(Number(btn.getAttribute('data-flag')));
    });
  });

  document.addEventListener('keydown', function (event) {
    var k = event.key.toLowerCase();
    if (k === '1' || k === '2' || k === '3' || k === '4') handlePlayerFlag(Number(k) - 1);
    else if (k === 'p') togglePause();
    else if (k === 'r') startGame();
  });

  syncHud();
  render();
})();

