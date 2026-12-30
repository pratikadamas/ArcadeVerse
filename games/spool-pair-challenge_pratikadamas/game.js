(function () {
  'use strict';

  var canvas = document.getElementById('spc-canvas');
  var ctx = canvas.getContext('2d');
  var scoreEl = document.getElementById('spc-score');
  var levelEl = document.getElementById('spc-level');
  var slackEl = document.getElementById('spc-slack');
  var pauseBtn = document.getElementById('spc-pause-btn');
  var restartBtn = document.getElementById('spc-restart-btn');
  var helpBtn = document.getElementById('spc-help-btn');
  var closeHelpBtn = document.getElementById('spc-close-help');
  var modalEl = document.getElementById('spc-modal');

  var W = canvas.width;
  var H = canvas.height;
  var LEFT_SPOOL = { x: 86, y: 150, r: 34, angle: 0, speed: 0 };
  var RIGHT_SPOOL = { x: W - 86, y: 150, r: 34, angle: 0, speed: 0 };

  var keys = {};
  var touchInput = { p1: 0, p2: 0 };
  var state = {
    slack: 45,
    score: 0,
    level: 1,
    paused: false,
    gameOver: false,
    obstacles: [],
    spawnTimer: 0,
    lastTime: performance.now()
  };

  function resetGame() {
    state.slack = 45;
    state.score = 0;
    state.level = 1;
    state.paused = false;
    state.gameOver = false;
    state.obstacles = [];
    state.spawnTimer = 0;
    LEFT_SPOOL.angle = 0;
    RIGHT_SPOOL.angle = 0;
    pauseBtn.textContent = 'Pause';
    updateHud();
  }

  function updateHud() {
    scoreEl.textContent = String(Math.floor(state.score));
    levelEl.textContent = String(state.level);
    slackEl.textContent = state.slack.toFixed(1) + '%';
  }

  function spawnObstacle() {
    var fromBottom = Math.random() > 0.35;
    var y = fromBottom ? (210 + Math.random() * 155) : (80 + Math.random() * 90);
    var dir = Math.random() > 0.5 ? 1 : -1;
    state.obstacles.push({
      x: dir > 0 ? -24 : W + 24,
      y: y,
      vx: dir * (110 + state.level * 22),
      r: 14 + Math.random() * 6,
      rot: 0
    });
  }

  function getCablePoint(t) {
    var x = LEFT_SPOOL.x + (RIGHT_SPOOL.x - LEFT_SPOOL.x) * t;
    var sag = (state.slack / 100) * 210;
    var y = LEFT_SPOOL.y + 4 * sag * t * (1 - t);
    return { x: x, y: y };
  }

  function update(dt) {
    if (state.paused || state.gameOver) return;

    var p1Dir = (keys['KeyW'] ? 1 : 0) - (keys['KeyS'] ? 1 : 0) || touchInput.p1;
    var p2Dir = (keys['ArrowUp'] ? 1 : 0) - (keys['ArrowDown'] ? 1 : 0) || touchInput.p2;

    // Different reel speeds: P1 has high torque (26), P2 has fine speed (19)
    LEFT_SPOOL.speed = p1Dir * 26;
    RIGHT_SPOOL.speed = p2Dir * 19;
    LEFT_SPOOL.angle += LEFT_SPOOL.speed * dt * 0.12;
    RIGHT_SPOOL.angle -= RIGHT_SPOOL.speed * dt * 0.12;

    // Either player's reel movement directly updates common slack
    var netTighten = (LEFT_SPOOL.speed + RIGHT_SPOOL.speed) * dt;
    var naturalDrift = 3.2 * dt;
    state.slack = Math.max(0, Math.min(100, state.slack - netTighten + naturalDrift));

    if (state.slack <= 2 || state.slack >= 98) {
      state.gameOver = true;
    }

    state.score += dt * 15;
    state.level = 1 + Math.floor(state.score / 200);

    state.spawnTimer += dt;
    var spawnInterval = Math.max(0.75, 2.1 - state.level * 0.15);
    if (state.spawnTimer >= spawnInterval) {
      state.spawnTimer = 0;
      spawnObstacle();
    }

    for (var i = state.obstacles.length - 1; i >= 0; i--) {
      var ob = state.obstacles[i];
      ob.x += ob.vx * dt;
      ob.rot += dt * 4;
      if (ob.x < -40 || ob.x > W + 40) {
        state.obstacles.splice(i, 1);
        continue;
      }
      // Check collision against sampled catenary cable
      for (var s = 0; s <= 24; s++) {
        var pt = getCablePoint(s / 24);
        if (Math.hypot(pt.x - ob.x, pt.y - ob.y) < ob.r + 4) {
          state.gameOver = true;
          break;
        }
      }
    }

    updateHud();
  }

  function drawSpool(spool, label) {
    ctx.save();
    ctx.translate(spool.x, spool.y);
    ctx.rotate(spool.angle);

    ctx.beginPath();
    ctx.arc(0, 0, spool.r, 0, Math.PI * 2);
    ctx.fillStyle = '#1e293b';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#38bdf8';
    ctx.stroke();

    for (var i = 0; i < 4; i++) {
      var a = (i * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * spool.r, Math.sin(a) * spool.r);
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, Math.PI * 2);
    ctx.fillStyle = '#f8fafc';
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = '#94a3b8';
    ctx.font = '12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, spool.x, spool.y - spool.r - 10);
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);

    // Draw catenary cable
    ctx.beginPath();
    for (var i = 0; i <= 40; i++) {
      var pt = getCablePoint(i / 40);
      if (i === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    }
    ctx.strokeStyle = state.slack < 15 || state.slack > 85 ? '#f87171' : '#38bdf8';
    ctx.lineWidth = 4;
    ctx.stroke();

    drawSpool(LEFT_SPOOL, 'P1 (W/S)');
    drawSpool(RIGHT_SPOOL, 'P2 (Up/Down)');

    for (var j = 0; j < state.obstacles.length; j++) {
      var ob = state.obstacles[j];
      ctx.save();
      ctx.translate(ob.x, ob.y);
      ctx.rotate(ob.rot);
      ctx.beginPath();
      ctx.arc(0, 0, ob.r, 0, Math.PI * 2);
      ctx.fillStyle = '#ef4444';
      ctx.fill();
      ctx.strokeStyle = '#fca5a5';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }

    if (state.paused || state.gameOver) {
      ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 26px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(state.gameOver ? 'LINE SNAPPED / HIT! Press Restart' : 'PAUSED', W / 2, H / 2);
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
    if (e.code === 'ArrowUp' || e.code === 'ArrowDown' || e.code === 'Space') {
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
