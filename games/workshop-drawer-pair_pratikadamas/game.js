(function () {
  'use strict';

  var canvas = document.getElementById('wdp-canvas');
  var ctx = canvas.getContext('2d');
  var scoreEl = document.getElementById('wdp-score');
  var levelEl = document.getElementById('wdp-level');
  var targetEl = document.getElementById('wdp-target');
  var livesEl = document.getElementById('wdp-lives');
  var pauseBtn = document.getElementById('wdp-pause-btn');
  var restartBtn = document.getElementById('wdp-restart-btn');
  var helpBtn = document.getElementById('wdp-help-btn');
  var closeHelpBtn = document.getElementById('wdp-close-help');
  var modalEl = document.getElementById('wdp-modal');

  var W = canvas.width;
  var H = canvas.height;
  var CX = W / 2;
  var CY = H / 2;
  var TRAY_R = 148;
  var PARTS = ['BOLT', 'GEAR', 'NUT', 'SPRING'];
  var PART_COLORS = {
    BOLT: '#38bdf8',
    GEAR: '#f59e0b',
    NUT: '#10b981',
    SPRING: '#a855f7'
  };

  var keys = {};
  var state = {
    score: 0,
    level: 1,
    lives: 3,
    trayAngle: 0,
    selectedSlot: 0,
    targetPart: 'BOLT',
    slots: [],
    paused: false,
    gameOver: false,
    lastTime: performance.now()
  };

  function buildTray(level) {
    var count = 8;
    var target = PARTS[(level - 1) % PARTS.length];
    state.targetPart = target;
    state.slots = [];
    for (var i = 0; i < count; i++) {
      var kind = i % 3 === 0 ? target : PARTS[(i + level) % PARTS.length];
      state.slots.push({
        index: i,
        kind: kind,
        credited: false
      });
    }
  }

  function resetGame() {
    state.score = 0;
    state.level = 1;
    state.lives = 3;
    state.trayAngle = 0;
    state.selectedSlot = 0;
    state.paused = false;
    state.gameOver = false;
    buildTray(1);
    pauseBtn.textContent = 'Pause';
    updateHud();
  }

  function updateHud() {
    scoreEl.textContent = String(state.score);
    levelEl.textContent = String(state.level);
    targetEl.textContent = state.targetPart;
    livesEl.textContent = String(state.lives);
  }

  function pickSelectedSlot() {
    if (state.paused || state.gameOver) return;
    var slot = state.slots[state.selectedSlot];
    if (!slot || slot.credited) return;

    if (slot.kind === state.targetPart) {
      // Credited permanently even if tray later changes direction
      slot.credited = true;
      state.score += 25 * state.level;

      var remaining = state.slots.filter(function (s) {
        return s.kind === state.targetPart && !s.credited;
      }).length;
      if (remaining === 0) {
        state.level += 1;
        buildTray(state.level);
      }
    } else {
      state.lives -= 1;
      if (state.lives <= 0) {
        state.lives = 0;
        state.gameOver = true;
      }
    }
    updateHud();
  }

  function update(dt) {
    if (state.paused || state.gameOver) return;
    var rotDir = (keys['KeyD'] ? 1 : 0) - (keys['KeyA'] ? 1 : 0);
    state.trayAngle += rotDir * 1.9 * dt;
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);

    // Draw rotary tray
    ctx.beginPath();
    ctx.arc(CX, CY, TRAY_R + 24, 0, Math.PI * 2);
    ctx.fillStyle = '#1e293b';
    ctx.fill();
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 3;
    ctx.stroke();

    var n = state.slots.length;
    for (var i = 0; i < n; i++) {
      var slot = state.slots[i];
      var angle = state.trayAngle + (i * 2 * Math.PI) / n;
      var sx = CX + Math.cos(angle) * TRAY_R;
      var sy = CY + Math.sin(angle) * TRAY_R;
      var isSel = i === state.selectedSlot;

      ctx.beginPath();
      ctx.arc(sx, sy, 28, 0, Math.PI * 2);
      ctx.fillStyle = slot.credited ? '#064e3b' : '#0f172a';
      ctx.fill();
      ctx.lineWidth = isSel ? 4 : 2;
      ctx.strokeStyle = isSel ? '#f8fafc' : (slot.credited ? '#10b981' : PART_COLORS[slot.kind]);
      ctx.stroke();

      ctx.fillStyle = slot.credited ? '#6ee7b7' : PART_COLORS[slot.kind];
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(slot.credited ? 'DONE' : slot.kind, sx, sy);
    }

    // Center target indicator
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('TARGET: ' + state.targetPart, CX, CY);

    if (state.paused || state.gameOver) {
      ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 24px system-ui, sans-serif';
      ctx.fillText(
        state.gameOver ? 'GAME OVER! Score: ' + state.score : 'PAUSED',
        CX,
        CY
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
    if (e.code === 'ArrowRight') {
      state.selectedSlot = (state.selectedSlot + 1) % state.slots.length;
    } else if (e.code === 'ArrowLeft') {
      state.selectedSlot = (state.selectedSlot - 1 + state.slots.length) % state.slots.length;
    } else if (e.code === 'Enter' || e.code === 'Space') {
      pickSelectedSlot();
    }
  });

  window.addEventListener('keyup', function (e) {
    keys[e.code] = false;
  });

  document.querySelectorAll('[data-p]').forEach(function (btn) {
    var act = btn.getAttribute('data-act');
    btn.addEventListener('click', function () {
      if (act === 'ccw') state.trayAngle -= 0.4;
      else if (act === 'cw') state.trayAngle += 0.4;
      else if (act === 'prev') state.selectedSlot = (state.selectedSlot - 1 + state.slots.length) % state.slots.length;
      else if (act === 'next') state.selectedSlot = (state.selectedSlot + 1) % state.slots.length;
      else if (act === 'pick') pickSelectedSlot();
    });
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
