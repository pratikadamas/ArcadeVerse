(function () {
  'use strict';

  var canvas = document.getElementById('scd-canvas');
  var ctx = canvas.getContext('2d');
  var scoreEl = document.getElementById('scd-score');
  var levelEl = document.getElementById('scd-level');
  var patchedEl = document.getElementById('scd-patched');
  var livesEl = document.getElementById('scd-lives');
  var pauseBtn = document.getElementById('scd-pause-btn');
  var restartBtn = document.getElementById('scd-restart-btn');
  var helpBtn = document.getElementById('scd-help-btn');
  var closeHelpBtn = document.getElementById('scd-close-help');
  var modalEl = document.getElementById('scd-modal');

  var LABELS = ['MIC-1', 'SYNTH-L', 'BASS-DI', 'AUX-2', 'TAPE-R'];
  var COLORS = ['#38bdf8', '#f59e0b', '#10b981', '#a855f7', '#f472b6'];

  var state = {
    score: 0,
    level: 1,
    lives: 3,
    paused: false,
    gameOver: false,
    leftJacks: [],
    rightJacks: [],
    p1Cursor: 0,
    p2Cursor: 0,
    pendingP1: null,
    pendingP2: null,
    connections: []
  };

  function shuffle(arr) {
    var copy = arr.slice();
    for (var i = copy.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  function buildPanel(level) {
    var leftLabels = shuffle(LABELS);
    var rightLabels = shuffle(LABELS);
    state.leftJacks = leftLabels.map(function (lbl, idx) {
      return { index: idx, label: lbl, x: 130, y: 75 + idx * 70, patched: false };
    });
    state.rightJacks = rightLabels.map(function (lbl, idx) {
      return { index: idx, label: lbl, x: canvas.width - 130, y: 75 + idx * 70, patched: false };
    });
    state.pendingP1 = null;
    state.pendingP2 = null;
    state.connections = [];
  }

  function resetGame() {
    state.score = 0;
    state.level = 1;
    state.lives = 3;
    state.paused = false;
    state.gameOver = false;
    state.p1Cursor = 0;
    state.p2Cursor = 0;
    buildPanel(1);
    pauseBtn.textContent = 'Pause';
    updateHud();
    draw();
  }

  function updateHud() {
    scoreEl.textContent = String(state.score);
    levelEl.textContent = String(state.level);
    patchedEl.textContent = state.connections.length + '/' + LABELS.length;
    livesEl.textContent = String(state.lives);
  }

  function tryCompletePatch() {
    if (state.pendingP1 === null || state.pendingP2 === null) return;
    var left = state.leftJacks[state.pendingP1];
    var right = state.rightJacks[state.pendingP2];
    if (!left || !right) return;

    if (left.label === right.label) {
      left.patched = true;
      right.patched = true;
      state.connections.push({
        leftIdx: left.index,
        rightIdx: right.index,
        color: COLORS[LABELS.indexOf(left.label) % COLORS.length]
      });
      state.score += 30 * state.level;
      state.pendingP1 = null;
      state.pendingP2 = null;

      if (state.connections.length === LABELS.length) {
        state.level += 1;
        buildPanel(state.level);
      }
    } else {
      state.lives -= 1;
      state.pendingP1 = null;
      state.pendingP2 = null;
      if (state.lives <= 0) {
        state.lives = 0;
        state.gameOver = true;
      }
    }
    updateHud();
  }

  function togglePlug(player) {
    if (state.paused || state.gameOver) return;
    if (player === 1) {
      var j1 = state.leftJacks[state.p1Cursor];
      if (!j1 || j1.patched) return;
      state.pendingP1 = state.pendingP1 === j1.index ? null : j1.index;
    } else {
      var j2 = state.rightJacks[state.p2Cursor];
      if (!j2 || j2.patched) return;
      state.pendingP2 = state.pendingP2 === j2.index ? null : j2.index;
    }
    tryCompletePatch();
    draw();
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Draw committed patch cables
    state.connections.forEach(function (conn) {
      var l = state.leftJacks[conn.leftIdx];
      var r = state.rightJacks[conn.rightIdx];
      ctx.beginPath();
      ctx.moveTo(l.x, l.y);
      ctx.bezierCurveTo(l.x + 160, l.y + 40, r.x - 160, r.y + 40, r.x, r.y);
      ctx.strokeStyle = conn.color;
      ctx.lineWidth = 4;
      ctx.stroke();
    });

    // Draw pending cable ends (never leaves ghost connection when swapped)
    if (state.pendingP1 !== null) {
      var p1 = state.leftJacks[state.pendingP1];
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p1.x + 70, p1.y + 18);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    if (state.pendingP2 !== null) {
      var p2 = state.rightJacks[state.pendingP2];
      ctx.beginPath();
      ctx.moveTo(p2.x, p2.y);
      ctx.lineTo(p2.x - 70, p2.y + 18);
      ctx.strokeStyle = '#f472b6';
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    // Draw Left & Right Jack Bays
    state.leftJacks.forEach(function (j, idx) {
      var sel = idx === state.p1Cursor;
      ctx.beginPath();
      ctx.arc(j.x, j.y, 14, 0, Math.PI * 2);
      ctx.fillStyle = j.patched ? '#10b981' : (state.pendingP1 === idx ? '#38bdf8' : '#1e293b');
      ctx.fill();
      ctx.lineWidth = sel ? 3 : 1.5;
      ctx.strokeStyle = sel ? '#f8fafc' : '#475569';
      ctx.stroke();

      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 12px monospace';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(j.label, j.x - 24, j.y);
    });

    state.rightJacks.forEach(function (j, idx) {
      var sel = idx === state.p2Cursor;
      ctx.beginPath();
      ctx.arc(j.x, j.y, 14, 0, Math.PI * 2);
      ctx.fillStyle = j.patched ? '#10b981' : (state.pendingP2 === idx ? '#f472b6' : '#1e293b');
      ctx.fill();
      ctx.lineWidth = sel ? 3 : 1.5;
      ctx.strokeStyle = sel ? '#f8fafc' : '#475569';
      ctx.stroke();

      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 12px monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(j.label, j.x + 24, j.y);
    });

    if (state.paused || state.gameOver) {
      ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 24px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        state.gameOver ? 'GAME OVER! Score: ' + state.score : 'PAUSED',
        canvas.width / 2,
        canvas.height / 2
      );
    }
  }

  window.addEventListener('keydown', function (e) {
    if (e.code === 'ArrowUp' || e.code === 'ArrowDown' || e.code === 'Space') e.preventDefault();
    if (state.paused || state.gameOver) return;

    if (e.code === 'KeyW') state.p1Cursor = (state.p1Cursor - 1 + LABELS.length) % LABELS.length;
    else if (e.code === 'KeyS') state.p1Cursor = (state.p1Cursor + 1) % LABELS.length;
    else if (e.code === 'Space') togglePlug(1);

    if (e.code === 'ArrowUp') state.p2Cursor = (state.p2Cursor - 1 + LABELS.length) % LABELS.length;
    else if (e.code === 'ArrowDown') state.p2Cursor = (state.p2Cursor + 1) % LABELS.length;
    else if (e.code === 'Enter') togglePlug(2);

    draw();
  });

  pauseBtn.addEventListener('click', function () {
    if (state.gameOver) return;
    state.paused = !state.paused;
    pauseBtn.textContent = state.paused ? 'Resume' : 'Pause';
    draw();
  });
  restartBtn.addEventListener('click', resetGame);
  helpBtn.addEventListener('click', function () {
    state.paused = true;
    modalEl.hidden = false;
    draw();
  });
  closeHelpBtn.addEventListener('click', function () {
    modalEl.hidden = true;
    state.paused = false;
    pauseBtn.textContent = 'Pause';
    draw();
  });

  resetGame();
})();
