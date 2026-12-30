(function () {
  'use strict';

  var canvas = document.getElementById('pfr-canvas');
  var ctx = canvas.getContext('2d');
  var scoreEl = document.getElementById('pfr-score');
  var levelEl = document.getElementById('pfr-level');
  var budgetEl = document.getElementById('pfr-budget');
  var undoBtn = document.getElementById('pfr-undo-btn');
  var pauseBtn = document.getElementById('pfr-pause-btn');
  var restartBtn = document.getElementById('pfr-restart-btn');
  var helpBtn = document.getElementById('pfr-help-btn');
  var closeHelpBtn = document.getElementById('pfr-close-help');
  var modalEl = document.getElementById('pfr-modal');

  var COLS = 4;
  var ROWS = 4;
  var CELL = 62;
  var LEFT_X = 80;
  var RIGHT_X = canvas.width - 80 - COLS * CELL;
  var TOP_Y = 85;

  var state = {
    score: 0,
    level: 1,
    budget: 12,
    paused: false,
    p1Cursor: { c: 0, r: 0 },
    p2Cursor: { c: 3, r: 0 },
    p1Folds: new Set(),
    p2Folds: new Set(),
    stencil: new Set(),
    history: []
  };

  function keyOf(c, r) {
    return c + ',' + r;
  }

  function buildStencil(level) {
    state.stencil = new Set();
    state.p1Folds = new Set();
    state.p2Folds = new Set();
    state.history = [];
    var count = Math.min(6, 3 + level);
    for (var i = 0; i < count; i++) {
      var c = (i + level) % COLS;
      var r = (i * 2 + level) % ROWS;
      state.stencil.add(keyOf(c, r));
    }
    state.budget = state.stencil.size * 2 + 4;
  }

  function resetGame() {
    state.score = 0;
    state.level = 1;
    state.paused = false;
    state.p1Cursor = { c: 0, r: 0 };
    state.p2Cursor = { c: 3, r: 0 };
    buildStencil(1);
    pauseBtn.textContent = 'Pause';
    updateHud();
    draw();
  }

  function updateHud() {
    scoreEl.textContent = String(state.score);
    levelEl.textContent = String(state.level);
    budgetEl.textContent = String(state.budget);
  }

  function checkWin() {
    if (state.p1Folds.size !== state.stencil.size || state.p2Folds.size !== state.stencil.size) {
      return false;
    }
    for (var k of state.stencil) {
      if (!state.p1Folds.has(k)) return false;
      var parts = k.split(',').map(Number);
      var mirroredKey = keyOf(COLS - 1 - parts[0], parts[1]);
      if (!state.p2Folds.has(mirroredKey)) return false;
    }
    return true;
  }

  function commitFold(player) {
    if (state.paused || state.budget <= 0) return;
    var cursor = player === 1 ? state.p1Cursor : state.p2Cursor;
    var set = player === 1 ? state.p1Folds : state.p2Folds;
    var k = keyOf(cursor.c, cursor.r);
    var added = !set.has(k);
    if (added) set.add(k);
    else set.delete(k);

    state.budget -= 1;
    state.history.push({ player: player, key: k, added: added });

    if (checkWin()) {
      state.score += 100 * state.level + state.budget * 10;
      state.level += 1;
      buildStencil(state.level);
    }
    updateHud();
    draw();
  }

  function undoLastTurn() {
    if (state.paused || state.history.length === 0) return;
    var last = state.history.pop();
    var set = last.player === 1 ? state.p1Folds : state.p2Folds;
    if (last.added) set.delete(last.key);
    else set.add(last.key);
    state.budget += 1;
    updateHud();
    draw();
  }

  function drawSheet(originX, folds, cursor, color, isMirrored) {
    for (var r = 0; r < ROWS; r++) {
      for (var c = 0; c < COLS; c++) {
        var x = originX + c * CELL;
        var y = TOP_Y + r * CELL;
        var k = keyOf(c, r);
        var targetKey = isMirrored ? keyOf(COLS - 1 - c, r) : k;
        var inStencil = state.stencil.has(targetKey);
        var isFolded = folds.has(k);

        ctx.fillStyle = isFolded ? color : (inStencil ? 'rgba(148, 163, 184, 0.2)' : '#0f172a');
        ctx.fillRect(x + 2, y + 2, CELL - 4, CELL - 4);
        ctx.strokeStyle = inStencil ? '#facc15' : '#334155';
        ctx.lineWidth = inStencil ? 2 : 1;
        ctx.strokeRect(x + 2, y + 2, CELL - 4, CELL - 4);
      }
    }

    var cx = originX + cursor.c * CELL;
    var cy = TOP_Y + cursor.r * CELL;
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 3;
    ctx.strokeRect(cx + 1, cy + 1, CELL - 2, CELL - 2);
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Center mirror axis
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(canvas.width / 2, 50);
    ctx.lineTo(canvas.width / 2, canvas.height - 40);
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.setLineDash([]);

    drawSheet(LEFT_X, state.p1Folds, state.p1Cursor, '#38bdf8', false);
    drawSheet(RIGHT_X, state.p2Folds, state.p2Cursor, '#a855f7', true);

    if (state.paused) {
      ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 24px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('PAUSED', canvas.width / 2, canvas.height / 2);
    }
  }

  window.addEventListener('keydown', function (e) {
    if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
    if (state.paused) return;

    if (e.code === 'KeyW') state.p1Cursor.r = Math.max(0, state.p1Cursor.r - 1);
    else if (e.code === 'KeyS') state.p1Cursor.r = Math.min(ROWS - 1, state.p1Cursor.r + 1);
    else if (e.code === 'KeyA') state.p1Cursor.c = Math.max(0, state.p1Cursor.c - 1);
    else if (e.code === 'KeyD') state.p1Cursor.c = Math.min(COLS - 1, state.p1Cursor.c + 1);
    else if (e.code === 'Space') commitFold(1);

    if (e.code === 'ArrowUp') state.p2Cursor.r = Math.max(0, state.p2Cursor.r - 1);
    else if (e.code === 'ArrowDown') state.p2Cursor.r = Math.min(ROWS - 1, state.p2Cursor.r + 1);
    else if (e.code === 'ArrowLeft') state.p2Cursor.c = Math.max(0, state.p2Cursor.c - 1);
    else if (e.code === 'ArrowRight') state.p2Cursor.c = Math.min(COLS - 1, state.p2Cursor.c + 1);
    else if (e.code === 'Enter') commitFold(2);

    if (e.code === 'KeyU') undoLastTurn();

    draw();
  });

  undoBtn.addEventListener('click', undoLastTurn);
  pauseBtn.addEventListener('click', function () {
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
