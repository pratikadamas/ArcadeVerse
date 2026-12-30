(function () {
  'use strict';

  var canvas = document.getElementById('trc-canvas');
  var ctx = canvas.getContext('2d');
  var scoreEl = document.getElementById('trc-score');
  var levelEl = document.getElementById('trc-level');
  var livesEl = document.getElementById('trc-lives');
  var angleEl = document.getElementById('trc-angle');
  var pauseBtn = document.getElementById('trc-pause-btn');
  var restartBtn = document.getElementById('trc-restart-btn');
  var helpBtn = document.getElementById('trc-help-btn');
  var closeHelpBtn = document.getElementById('trc-close-help');
  var modalEl = document.getElementById('trc-modal');

  var W = canvas.width;
  var H = canvas.height;
  var RAMP_PIVOT = { x: 80, y: 170, length: 95 };
  var GRAVITY = 420;

  var keys = {};
  var touchInput = { p1: 0, p2: 0 };
  var state = {
    sharedScore: 0,
    level: 1,
    lives: 3,
    rampDeg: 25,
    catcherX: W * 0.65,
    catcherW: 96,
    catcherH: 18,
    catcherY: H - 36,
    parcels: [],
    spawnTimer: 0.5,
    paused: false,
    gameOver: false,
    lastTime: performance.now()
  };

  function resetGame() {
    state.sharedScore = 0;
    state.level = 1;
    state.lives = 3;
    state.rampDeg = 25;
    state.catcherX = W * 0.65;
    state.parcels = [];
    state.spawnTimer = 0.5;
    state.paused = false;
    state.gameOver = false;
    pauseBtn.textContent = 'Pause';
    updateHud();
  }

  function updateHud() {
    scoreEl.textContent = String(state.sharedScore);
    levelEl.textContent = String(state.level);
    livesEl.textContent = String(state.lives);
    angleEl.textContent = Math.round(state.rampDeg) + ' deg';
  }

  function launchParcel() {
    var rad = (state.rampDeg * Math.PI) / 180;
    var speed = 280 + state.level * 24 + Math.random() * 50;
    var tipX = RAMP_PIVOT.x + Math.cos(-rad) * RAMP_PIVOT.length;
    var tipY = RAMP_PIVOT.y + Math.sin(-rad) * RAMP_PIVOT.length;

    state.parcels.push({
      x: tipX,
      y: tipY,
      vx: Math.cos(-rad) * speed,
      vy: Math.sin(-rad) * speed,
      size: 18,
      caught: false
    });
  }

  function update(dt) {
    if (state.paused || state.gameOver) return;

    // Player 1 controls ramp angle only
    var p1Dir = (keys['KeyW'] ? 1 : 0) - (keys['KeyS'] ? 1 : 0) || touchInput.p1;
    state.rampDeg = Math.max(5, Math.min(65, state.rampDeg + p1Dir * 55 * dt));

    // Player 2 controls catcher position only (no access to ramp inputs)
    var p2Dir = (keys['ArrowRight'] ? 1 : 0) - (keys['ArrowLeft'] ? 1 : 0) || touchInput.p2;
    state.catcherX = Math.max(
      170 + state.catcherW / 2,
      Math.min(W - state.catcherW / 2 - 12, state.catcherX + p2Dir * 360 * dt)
    );

    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      launchParcel();
      state.spawnTimer = Math.max(0.85, 2.2 - state.level * 0.14);
    }

    for (var i = state.parcels.length - 1; i >= 0; i--) {
      var p = state.parcels[i];
      p.vy += GRAVITY * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      var hitX = Math.abs(p.x - state.catcherX) <= (state.catcherW / 2 + p.size / 2);
      var hitY = p.y + p.size / 2 >= state.catcherY && p.y - p.size / 2 <= state.catcherY + state.catcherH;

      if (hitX && hitY && p.vy > 0) {
        // Caught parcel advances shared score for both players
        state.sharedScore += 10 * state.level;
        state.level = 1 + Math.floor(state.sharedScore / 100);
        state.parcels.splice(i, 1);
        continue;
      }

      if (p.y > H + 24 || p.x > W + 30) {
        state.parcels.splice(i, 1);
        state.lives -= 1;
        if (state.lives <= 0) {
          state.lives = 0;
          state.gameOver = true;
        }
      }
    }

    updateHud();
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);

    // Draw launch ramp
    var rad = (state.rampDeg * Math.PI) / 180;
    var tipX = RAMP_PIVOT.x + Math.cos(-rad) * RAMP_PIVOT.length;
    var tipY = RAMP_PIVOT.y + Math.sin(-rad) * RAMP_PIVOT.length;

    ctx.beginPath();
    ctx.moveTo(RAMP_PIVOT.x, RAMP_PIVOT.y);
    ctx.lineTo(tipX, tipY);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(RAMP_PIVOT.x, RAMP_PIVOT.y, 10, 0, Math.PI * 2);
    ctx.fillStyle = '#f8fafc';
    ctx.fill();

    // Draw catcher cart
    ctx.fillStyle = '#10b981';
    ctx.fillRect(state.catcherX - state.catcherW / 2, state.catcherY, state.catcherW, state.catcherH);
    ctx.strokeStyle = '#6ee7b7';
    ctx.lineWidth = 2;
    ctx.strokeRect(state.catcherX - state.catcherW / 2, state.catcherY, state.catcherW, state.catcherH);

    // Draw parcels
    for (var i = 0; i < state.parcels.length; i++) {
      var p = state.parcels[i];
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      ctx.strokeStyle = '#fef3c7';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }

    if (state.paused || state.gameOver) {
      ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 24px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        state.gameOver ? 'GAME OVER! Shared Score: ' + state.sharedScore : 'PAUSED',
        W / 2,
        H / 2
      );
    }
  }

  function loop(now) {
    var dt = Math.min(0.05, (now - state.lastTime) / 1000);
    state.lastTime = now;
    update(dt);
    draw();
    requestAnimationFrame(loop);
  }

  window.addEventListener('keydown', function (e) {
    if (e.code === 'ArrowLeft' || e.code === 'ArrowRight' || e.code === 'Space') {
      e.preventDefault();
    }
    keys[e.code] = true;
  });

  window.addEventListener('keyup', function (e) {
    keys[e.code] = false;
  });

  document.querySelectorAll('[data-p]').forEach(function (btn) {
    var p = btn.getAttribute('data-p') === '1' ? 'p1' : 'p2';
    var dir = parseInt(btn.getAttribute('data-dir'), 10);
    btn.addEventListener('pointerdown', function () { touchInput[p] = dir; });
    btn.addEventListener('pointerup', function () { touchInput[p] = 0; });
    btn.addEventListener('pointerleave', function () { touchInput[p] = 0; });
  });

  pauseBtn.addEventListener('click', function () {
    if (state.gameOver) return;
    state.paused = !state.paused;
    pauseBtn.textContent = state.paused ? 'Resume' : 'Pause';
  });

  restartBtn.addEventListener('click', resetGame);
  helpBtn.addEventListener('click', function () {
    state.paused = true;
    modalEl.hidden = false;
  });
  closeHelpBtn.addEventListener('click', function () {
    modalEl.hidden = true;
    state.paused = false;
    pauseBtn.textContent = 'Pause';
  });

  resetGame();
  requestAnimationFrame(loop);
})();
