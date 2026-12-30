(function () {
  'use strict';

  var STORAGE_KEY = 'arcadeverse:telescope-mirror-cap:best';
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
    dome: 1,
    lives: 3,
    closed: [false, false, false, false, false, false],
    order: [0, 1, 2, 3, 4, 5],
    step: 0,
    rafId: null
  };

  function setupDome(domeNum) {
    state.dome = domeNum;
    state.closed = [false, false, false, false, false, false];
    state.step = 0;
    var arr = [0, 1, 2, 3, 4, 5];
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    state.order = arr;
    el.status.textContent = 'Dome #' + domeNum + ': Close Petal ' + (state.order[0] + 1) + ' next.';
    syncHud();
  }

  function syncHud() {
    el.score.textContent = String(state.score);
    el.best.textContent = String(state.best);
    el.level.textContent = String(state.dome);
    el.lives.textContent = String(state.lives);
    el.overlayStart.classList.toggle('hidden', state.mode !== 'start');
    el.overlayPause.classList.toggle('hidden', state.mode !== 'paused');
    el.overlayGameOver.classList.toggle('hidden', state.mode !== 'gameover');
  }

  function startGame() {
    state.mode = 'playing';
    state.score = 0;
    state.lives = 3;
    setupDome(1);
    if (!state.rafId) {
      state.rafId = requestAnimationFrame(loop);
    }
  }

  function togglePause() {
    if (state.mode === 'playing') state.mode = 'paused';
    else if (state.mode === 'paused') state.mode = 'playing';
    syncHud();
  }

  function closePetal(idx) {
    if (state.mode !== 'playing' || state.closed[idx]) return;
    var expected = state.order[state.step];
    if (idx === expected) {
      state.closed[idx] = true;
      state.step += 1;
      state.score += 40;
      if (state.step >= 6) {
        state.score += 120 + state.dome * 25;
        if (state.score > state.best) {
          state.best = state.score;
          writeBest(state.best);
        }
        el.status.textContent = 'Primary mirror sealed safely! Advancing to next dome.';
        setupDome(state.dome + 1);
        return;
      }
      el.status.textContent = 'Sealed Petal ' + (idx + 1) + '. Next target: Petal ' + (state.order[state.step] + 1) + '.';
    } else {
      state.lives -= 1;
      el.status.textContent = 'Out of order! Close Petal ' + (expected + 1) + ' first.';
      if (state.lives <= 0) {
        state.mode = 'gameover';
        el.gameoverSummary.textContent = 'Final Score: ' + state.score + ' (Best: ' + state.best + ')';
      }
    }
    syncHud();
  }

  function render() {
    var w = canvas.width;
    var h = canvas.height;
    var cx = w / 2;
    var cy = h / 2 + 10;
    var mirrorR = 132;
    var nextPetal = state.order[state.step];

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#0a1426';
    ctx.fillRect(0, 0, w, h);

    // Parabolic primary glass mirror
    var grad = ctx.createRadialGradient(cx, cy, 12, cx, cy, mirrorR);
    grad.addColorStop(0, '#7dd3fc');
    grad.addColorStop(0.7, '#0369a1');
    grad.addColorStop(1, '#0c4a6e');
    ctx.beginPath();
    ctx.arc(cx, cy, mirrorR, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 4;
    ctx.stroke();

    // 6 petal dust covers
    for (var i = 0; i < 6; i++) {
      var a0 = (i * Math.PI) / 3 - Math.PI / 2;
      var a1 = a0 + Math.PI / 3;
      var mid = (a0 + a1) / 2;
      var isClosed = state.closed[i];
      var isNext = i === nextPetal && state.mode === 'playing';

      ctx.beginPath();
      if (isClosed) {
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, mirrorR - 2, a0, a1);
        ctx.closePath();
        ctx.fillStyle = '#334155';
        ctx.fill();
        ctx.strokeStyle = '#10b981';
        ctx.lineWidth = 2;
        ctx.stroke();
      } else {
        var rOut = mirrorR + 42;
        ctx.arc(cx, cy, rOut, a0 + 0.06, a1 - 0.06);
        ctx.lineTo(cx + Math.cos(a1 - 0.06) * (mirrorR + 6), cy + Math.sin(a1 - 0.06) * (mirrorR + 6));
        ctx.arc(cx, cy, mirrorR + 6, a1 - 0.06, a0 + 0.06, true);
        ctx.closePath();
        ctx.fillStyle = isNext ? 'rgba(245, 158, 11, 0.35)' : '#1e293b';
        ctx.fill();
        ctx.strokeStyle = isNext ? '#f59e0b' : '#475569';
        ctx.lineWidth = isNext ? 3 : 2;
        ctx.stroke();
      }

      var lx = cx + Math.cos(mid) * (isClosed ? mirrorR * 0.55 : mirrorR + 24);
      var ly = cy + Math.sin(mid) * (isClosed ? mirrorR * 0.55 : mirrorR + 24);
      ctx.fillStyle = isNext ? '#fde68a' : '#e2e8f0';
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(String(i + 1), lx, ly + 5);
    }

    ctx.fillStyle = '#f59e0b';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      state.mode === 'playing'
        ? 'NEXT PETAL TO CLOSE: [' + (nextPetal + 1) + ']'
        : 'OBSERVATORY DAWN SHUTDOWN',
      cx,
      30
    );
  }

  function loop() {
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

  document.querySelectorAll('[data-petal]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      closePetal(Number(btn.getAttribute('data-petal')));
    });
  });

  document.addEventListener('keydown', function (event) {
    var k = event.key.toLowerCase();
    if (k >= '1' && k <= '6') closePetal(Number(k) - 1);
    else if (k === 'p') togglePause();
    else if (k === 'r') startGame();
  });

  syncHud();
  render();
})();
