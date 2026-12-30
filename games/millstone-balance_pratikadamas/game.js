(function () {
  'use strict';

  var STORAGE_KEY = 'arcadeverse:millstone-balance:best';
  var canvas = document.getElementById('game-canvas');
  var ctx = canvas.getContext('2d');

  var el = {
    score: document.getElementById('hud-score'),
    best: document.getElementById('hud-best'),
    level: document.getElementById('hud-level'),
    shots: document.getElementById('hud-shots'),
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
    shotsLeft: 12,
    pockets: [0, 0, 0, 0],
    targetX: 0,
    targetY: 0,
    angle: 0,
    rafId: null,
    lastTs: 0
  };

  function setupLevel(levelNum) {
    state.level = levelNum;
    state.pockets = [0, 0, 0, 0];
    var maxOffset = Math.min(5, 2 + Math.floor(levelNum / 2));
    var tx = 0;
    var ty = 0;
    while (tx === 0 && ty === 0) {
      tx = Math.floor(Math.random() * (maxOffset * 2 + 1)) - maxOffset;
      ty = Math.floor(Math.random() * (maxOffset * 2 + 1)) - maxOffset;
    }
    state.targetX = tx;
    state.targetY = ty;
    state.shotsLeft = Math.abs(tx) + Math.abs(ty) + 4;
    el.status.textContent = 'Stone #' + levelNum + ' mounted. Drop lead shot to pull the dot to center.';
    syncHud();
  }

  function syncHud() {
    el.score.textContent = String(state.score);
    el.best.textContent = String(state.best);
    el.level.textContent = String(state.level);
    el.shots.textContent = String(state.shotsLeft);
    el.overlayStart.classList.toggle('hidden', state.mode !== 'start');
    el.overlayPause.classList.toggle('hidden', state.mode !== 'paused');
    el.overlayGameOver.classList.toggle('hidden', state.mode !== 'gameover');
  }

  function getImbalance() {
    var x = state.targetX + (state.pockets[1] - state.pockets[3]);
    var y = state.targetY + (state.pockets[2] - state.pockets[0]);
    return { x: x, y: y };
  }

  function dropShot(pocketIndex) {
    if (state.mode !== 'playing' || state.shotsLeft <= 0) return;
    state.pockets[pocketIndex] += 1;
    state.shotsLeft -= 1;

    var imb = getImbalance();
    if (imb.x === 0 && imb.y === 0) {
      state.score += 150 + state.shotsLeft * 25 + state.level * 20;
      if (state.score > state.best) {
        state.best = state.score;
        writeBest(state.best);
      }
      el.status.textContent = 'Dead true! Runner stone balanced. Advancing to next stone.';
      setupLevel(state.level + 1);
      return;
    }

    if (state.shotsLeft <= 0) {
      state.mode = 'gameover';
      el.gameoverSummary.textContent = 'Final Score: ' + state.score + ' (Best: ' + state.best + ')';
      syncHud();
      return;
    }

    var labels = ['North', 'East', 'South', 'West'];
    el.status.textContent = 'Dropped lead shot into ' + labels[pocketIndex] + ' pocket. Offset (' + imb.x + ', ' + imb.y + ').';
    syncHud();
  }

  function startGame() {
    state.mode = 'playing';
    state.score = 0;
    state.lastTs = performance.now();
    setupLevel(1);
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

  function render() {
    var w = canvas.width;
    var h = canvas.height;
    var cx = w / 2;
    var cy = h / 2;
    var radius = 152;
    var imb = getImbalance();
    var wobbleMag = Math.hypot(imb.x, imb.y);

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, h);

    var wx = Math.cos(state.angle * 3) * Math.min(28, wobbleMag * 5);
    var wy = Math.sin(state.angle * 3) * Math.min(28, wobbleMag * 5);

    ctx.save();
    ctx.translate(cx + wx * 0.25, cy + wy * 0.25);
    ctx.rotate(state.angle);

    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fillStyle = '#334155';
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = wobbleMag === 0 ? '#10b981' : '#64748b';
    ctx.stroke();

    ctx.strokeStyle = 'rgba(148,163,184,0.35)';
    ctx.lineWidth = 2;
    for (var i = 0; i < 8; i++) {
      var a = (i * Math.PI) / 4;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 36, Math.sin(a) * 36);
      ctx.lineTo(Math.cos(a) * (radius - 12), Math.sin(a) * (radius - 12));
      ctx.stroke();
    }
    ctx.restore();

    ctx.beginPath();
    ctx.arc(cx, cy, 24, 0, Math.PI * 2);
    ctx.strokeStyle = '#10b981';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    var dotX = cx + imb.x * 20;
    var dotY = cy + imb.y * 20;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(dotX, dotY);
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(dotX, dotY, 10, 0, Math.PI * 2);
    ctx.fillStyle = wobbleMag === 0 ? '#10b981' : '#f43f5e';
    ctx.fill();

    var pocketPos = [
      { x: cx, y: cy - radius - 26, label: 'N: ' + state.pockets[0] },
      { x: cx + radius + 42, y: cy + 4, label: 'E: ' + state.pockets[1] },
      { x: cx, y: cy + radius + 34, label: 'S: ' + state.pockets[2] },
      { x: cx - radius - 42, y: cy + 4, label: 'W: ' + state.pockets[3] }
    ];
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (var p = 0; p < pocketPos.length; p++) {
      ctx.fillText(pocketPos[p].label, pocketPos[p].x, pocketPos[p].y);
    }
  }

  function loop(ts) {
    var dt = Math.min(0.05, Math.max(0, (ts - state.lastTs) / 1000));
    state.lastTs = ts;
    if (state.mode === 'playing') {
      state.angle += dt * (1.2 + state.level * 0.12);
    }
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

  document.querySelectorAll('[data-pocket]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      dropShot(Number(btn.getAttribute('data-pocket')));
    });
  });

  document.addEventListener('keydown', function (event) {
    var k = event.key.toLowerCase();
    if (k === 'w' || k === '1') dropShot(0);
    else if (k === 'd' || k === '2') dropShot(1);
    else if (k === 's' || k === '3') dropShot(2);
    else if (k === 'a' || k === '4') dropShot(3);
    else if (k === 'p') togglePause();
    else if (k === 'r') startGame();
  });

  syncHud();
  render();
})();
