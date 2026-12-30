(function () {
  'use strict';

  var canvas = document.getElementById('ppr-canvas');
  var ctx = canvas.getContext('2d');
  var scoreEl = document.getElementById('ppr-score');
  var relaysEl = document.getElementById('ppr-relays');
  var livesEl = document.getElementById('ppr-lives');
  var pauseBtn = document.getElementById('ppr-pause-btn');
  var restartBtn = document.getElementById('ppr-restart-btn');
  var helpBtn = document.getElementById('ppr-help-btn');
  var closeHelpBtn = document.getElementById('ppr-close-help');
  var modalEl = document.getElementById('ppr-modal');

  var W = canvas.width;
  var H = canvas.height;
  var WALL_X = W / 2;

  var keys = {};
  var state = {
    score: 0,
    relays: 0,
    lives: 3,
    paused: false,
    gameOver: false,
    time: 0,
    p1: { x: 140, y: 120 },
    p2: { x: W - 140, y: 280 },
    slots: [
      { y: 90, h: 64, phase: 0 },
      { y: 205, h: 64, phase: 2.1 },
      { y: 320, h: 64, phase: 4.2 }
    ],
    pot: {
      x: 140,
      y: 120,
      vx: 0,
      owner: 'P1',
      inTransit: false,
      handedOff: false
    },
    lastTime: performance.now()
  };

  function isSlotOpen(slot, t) {
    return Math.sin(t * 1.8 + slot.phase) > -0.15;
  }

  function resetGame() {
    state.score = 0;
    state.relays = 0;
    state.lives = 3;
    state.paused = false;
    state.gameOver = false;
    state.time = 0;
    state.p1.y = 120;
    state.p2.y = 280;
    state.pot = {
      x: state.p1.x,
      y: state.p1.y,
      vx: 0,
      owner: 'P1',
      inTransit: false,
      handedOff: false
    };
    pauseBtn.textContent = 'Pause';
    updateHud();
  }

  function updateHud() {
    scoreEl.textContent = String(state.score);
    relaysEl.textContent = String(state.relays);
    livesEl.textContent = String(state.lives);
  }

  function triggerPass(player) {
    if (state.paused || state.gameOver || state.pot.inTransit) return;
    if (player === 1 && state.pot.owner === 'P1') {
      state.pot.inTransit = true;
      state.pot.handedOff = false;
      state.pot.vx = 420;
    } else if (player === 2 && state.pot.owner === 'P2') {
      state.pot.inTransit = true;
      state.pot.handedOff = false;
      state.pot.vx = -420;
    }
  }

  function update(dt) {
    if (state.paused || state.gameOver) return;
    state.time += dt;

    var p1Move = (keys['KeyS'] ? 1 : 0) - (keys['KeyW'] ? 1 : 0);
    var p2Move = (keys['ArrowDown'] ? 1 : 0) - (keys['ArrowUp'] ? 1 : 0);

    state.p1.y = Math.max(44, Math.min(H - 44, state.p1.y + p1Move * 260 * dt));
    state.p2.y = Math.max(44, Math.min(H - 44, state.p2.y + p2Move * 260 * dt));

    if (!state.pot.inTransit) {
      var holder = state.pot.owner === 'P1' ? state.p1 : state.p2;
      state.pot.x = holder.x;
      state.pot.y = holder.y;
    } else {
      var prevX = state.pot.x;
      state.pot.x += state.pot.vx * dt;

      // Check crossing the central staggered slot wall
      var crossed = (prevX < WALL_X && state.pot.x >= WALL_X) || (prevX > WALL_X && state.pot.x <= WALL_X);
      if (crossed && !state.pot.handedOff) {
        var alignedOpen = state.slots.some(function (s) {
          return isSlotOpen(s, state.time) && Math.abs(state.pot.y - s.y) <= s.h / 2;
        });

        if (alignedOpen) {
          // Ownership changes exactly once per open-slot handoff
          state.pot.owner = state.pot.owner === 'P1' ? 'P2' : 'P1';
          state.pot.handedOff = true;
          state.relays += 1;
          state.score += 25;
        } else {
          // Blocked by closed wall
          state.pot.inTransit = false;
          state.pot.vx = 0;
          state.lives -= 1;
          if (state.lives <= 0) {
            state.lives = 0;
            state.gameOver = true;
          }
        }
      }

      if (state.pot.inTransit) {
        if (state.pot.owner === 'P2' && state.pot.x >= state.p2.x) {
          state.pot.inTransit = false;
          state.pot.vx = 0;
        } else if (state.pot.owner === 'P1' && state.pot.x <= state.p1.x) {
          state.pot.inTransit = false;
          state.pot.vx = 0;
        }
      }
    }

    updateHud();
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);

    // Draw zone dividers & staggered slots
    ctx.fillStyle = '#334155';
    ctx.fillRect(WALL_X - 6, 0, 12, H);

    for (var i = 0; i < state.slots.length; i++) {
      var s = state.slots[i];
      var open = isSlotOpen(s, state.time);
      ctx.fillStyle = open ? '#020617' : '#ef4444';
      ctx.fillRect(WALL_X - 8, s.y - s.h / 2, 16, s.h);
      ctx.strokeStyle = open ? '#22c55e' : '#fca5a5';
      ctx.lineWidth = 2;
      ctx.strokeRect(WALL_X - 8, s.y - s.h / 2, 16, s.h);
    }

    // Draw Player 1 & Player 2 platforms
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(state.p1.x - 16, state.p1.y - 24, 32, 48);
    ctx.fillStyle = '#a855f7';
    ctx.fillRect(state.p2.x - 16, state.p2.y - 24, 32, 48);

    // Draw potted plant
    ctx.save();
    ctx.translate(state.pot.x, state.pot.y);
    ctx.fillStyle = '#d97706';
    ctx.fillRect(-12, 0, 24, 16);
    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.arc(0, -6, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (state.paused || state.gameOver) {
      ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 24px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        state.gameOver ? 'GAME OVER! Relays: ' + state.relays : 'PAUSED',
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
    if (e.code === 'ArrowUp' || e.code === 'ArrowDown' || e.code === 'ArrowLeft' || e.code === 'Space') {
      e.preventDefault();
    }
    keys[e.code] = true;
    if (e.code === 'KeyD' || e.code === 'Space') triggerPass(1);
    if (e.code === 'ArrowLeft' || e.code === 'Enter') triggerPass(2);
  });

  window.addEventListener('keyup', function (e) {
    keys[e.code] = false;
  });

  document.querySelectorAll('[data-p]').forEach(function (btn) {
    var p = parseInt(btn.getAttribute('data-p'), 10);
    var act = btn.getAttribute('data-act');
    btn.addEventListener('click', function () {
      if (act === 'pass') triggerPass(p);
      else if (act === 'up') {
        if (p === 1) state.p1.y = Math.max(44, state.p1.y - 32);
        else state.p2.y = Math.max(44, state.p2.y - 32);
      } else if (act === 'down') {
        if (p === 1) state.p1.y = Math.min(H - 44, state.p1.y + 32);
        else state.p2.y = Math.min(H - 44, state.p2.y + 32);
      }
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
