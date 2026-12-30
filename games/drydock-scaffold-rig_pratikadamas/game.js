(function () {
  'use strict';

  var STORAGE_KEY = 'arcadeverse:drydock-scaffold-rig:best';
  var COLS = 6;
  var ROWS = 3;
  var canvas = document.getElementById('game-canvas');
  var ctx = canvas.getContext('2d');

  var el = {
    score: document.getElementById('hud-score'),
    best: document.getElementById('hud-best'),
    level: document.getElementById('hud-level'),
    braces: document.getElementById('hud-braces'),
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
    requiredPerSide: 2,
    selected: { r: 0, c: 0 },
    grid: [],
    rafId: null
  };

  function setupLevel(levelNum) {
    state.level = levelNum;
    state.requiredPerSide = Math.min(6, 1 + levelNum);
    state.grid = [];
    for (var r = 0; r < ROWS; r++) {
      var row = [];
      for (var c = 0; c < COLS; c++) {
        row.push({ braced: false, hatch: false });
      }
      state.grid.push(row);
    }
    var hatchPairs = [
      [1, 2],
      [0, 3],
      [2, 5],
      [1, 4]
    ];
    var h1 = hatchPairs[(levelNum - 1) % hatchPairs.length];
    var h2 = hatchPairs[levelNum % hatchPairs.length];
    state.grid[h1[0]][h1[1]].hatch = true;
    state.grid[h2[0]][h2[1]].hatch = true;
    state.selected = { r: 0, c: 0 };
    el.status.textContent = 'Stage ' + levelNum + ': Place ' + state.requiredPerSide + ' braces on LEFT and ' + state.requiredPerSide + ' on RIGHT. Keep amber hatches clear.';
    syncHud();
  }

  function countBraces() {
    var left = 0;
    var right = 0;
    for (var r = 0; r < ROWS; r++) {
      for (var c = 0; c < COLS; c++) {
        if (state.grid[r][c].braced) {
          if (c < COLS / 2) left += 1;
          else right += 1;
        }
      }
    }
    return { left: left, right: right, total: left + right };
  }

  function syncHud() {
    var counts = countBraces();
    el.score.textContent = String(state.score);
    el.best.textContent = String(state.best);
    el.level.textContent = String(state.level);
    el.braces.textContent = counts.left + 'L / ' + counts.right + 'R';
    el.overlayStart.classList.toggle('hidden', state.mode !== 'start');
    el.overlayPause.classList.toggle('hidden', state.mode !== 'paused');
    el.overlayGameOver.classList.toggle('hidden', state.mode !== 'gameover');
  }

  function toggleBay(r, c) {
    if (state.mode !== 'playing') return;
    var cell = state.grid[r][c];
    if (cell.hatch) {
      el.status.textContent = 'Blocked hatch bay! Cannot install a cross-brace over a stern hatch.';
      return;
    }
    cell.braced = !cell.braced;
    el.status.textContent = cell.braced
      ? 'Installed steel cross-brace at bay (' + (r + 1) + ', ' + (c + 1) + ').'
      : 'Removed cross-brace at bay (' + (r + 1) + ', ' + (c + 1) + ').';
    syncHud();
  }

  function verifyRig() {
    if (state.mode !== 'playing') return;
    var counts = countBraces();
    if (counts.left === state.requiredPerSide && counts.right === state.requiredPerSide) {
      state.score += 150 + state.level * 50;
      if (state.score > state.best) {
        state.best = state.score;
        writeBest(state.best);
      }
      el.status.textContent = 'Balanced rig approved! Advancing to next stern section.';
      setupLevel(state.level + 1);
    } else {
      el.status.textContent = 'Unbalanced: need ' + state.requiredPerSide + 'L / ' + state.requiredPerSide + 'R (currently ' + counts.left + 'L / ' + counts.right + 'R).';
    }
    syncHud();
  }

  function startGame() {
    state.mode = 'playing';
    state.score = 0;
    setupLevel(1);
    if (!state.rafId) {
      state.rafId = requestAnimationFrame(loop);
    }
  }

  function togglePause() {
    if (state.mode === 'playing') state.mode = 'paused';
    else if (state.mode === 'paused') state.mode = 'playing';
    syncHud();
  }

  function render() {
    var w = canvas.width;
    var h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, h);

    // Curved ship stern silhouette
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.moveTo(120, 70);
    ctx.lineTo(720, 70);
    ctx.quadraticCurveTo(750, 320, 420, 390);
    ctx.quadraticCurveTo(90, 320, 120, 70);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Centerline divider
    ctx.strokeStyle = 'rgba(56,189,248,0.4)';
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(420, 50);
    ctx.lineTo(420, 410);
    ctx.stroke();
    ctx.setLineDash([]);

    var bayW = 92;
    var bayH = 82;
    var startX = (w - COLS * bayW) / 2;
    var startY = 104;

    for (var r = 0; r < ROWS; r++) {
      for (var c = 0; c < COLS; c++) {
        var x = startX + c * bayW + 4;
        var y = startY + r * bayH + 4;
        var bw = bayW - 8;
        var bh = bayH - 8;
        var cell = state.grid[r][c];
        var isSel = state.selected.r === r && state.selected.c === c;

        ctx.fillStyle = cell.hatch ? 'rgba(245,158,11,0.22)' : 'rgba(15,23,42,0.75)';
        ctx.fillRect(x, y, bw, bh);
        ctx.strokeStyle = isSel ? '#38bdf8' : (cell.hatch ? '#f59e0b' : '#475569');
        ctx.lineWidth = isSel ? 3 : 2;
        ctx.strokeRect(x, y, bw, bh);

        if (cell.hatch) {
          ctx.fillStyle = '#fbbf24';
          ctx.font = 'bold 12px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('HATCH', x + bw / 2, y + bh / 2 + 4);
        } else if (cell.braced) {
          ctx.strokeStyle = '#10b981';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(x + 6, y + 6);
          ctx.lineTo(x + bw - 6, y + bh - 6);
          ctx.moveTo(x + bw - 6, y + 6);
          ctx.lineTo(x + 6, y + bh - 6);
          ctx.stroke();
        }
      }
    }

    var counts = countBraces();
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PORT: ' + counts.left + ' / ' + state.requiredPerSide, 260, 44);
    ctx.fillText('STARBOARD: ' + counts.right + ' / ' + state.requiredPerSide, 580, 44);
  }

  function loop() {
    render();
    state.rafId = requestAnimationFrame(loop);
  }

  canvas.addEventListener('pointerdown', function (event) {
    if (state.mode !== 'playing') return;
    var rect = canvas.getBoundingClientRect();
    var sx = canvas.width / rect.width;
    var sy = canvas.height / rect.height;
    var x = (event.clientX - rect.left) * sx;
    var y = (event.clientY - rect.top) * sy;
    var bayW = 92;
    var bayH = 82;
    var startX = (canvas.width - COLS * bayW) / 2;
    var startY = 104;
    var c = Math.floor((x - startX) / bayW);
    var r = Math.floor((y - startY) / bayH);
    if (r >= 0 && r < ROWS && c >= 0 && c < COLS) {
      state.selected = { r: r, c: c };
      toggleBay(r, c);
    }
  });

  document.getElementById('btn-start').addEventListener('click', startGame);
  document.getElementById('btn-retry').addEventListener('click', startGame);
  document.getElementById('btn-restart').addEventListener('click', startGame);
  document.getElementById('btn-pause').addEventListener('click', togglePause);
  document.getElementById('btn-resume').addEventListener('click', togglePause);
  document.getElementById('btn-toggle').addEventListener('click', function () {
    toggleBay(state.selected.r, state.selected.c);
  });
  document.getElementById('btn-verify').addEventListener('click', verifyRig);
  document.getElementById('btn-theme').addEventListener('click', function () {
    var isLight = document.documentElement.getAttribute('data-theme') === 'light';
    document.documentElement.setAttribute('data-theme', isLight ? 'dark' : 'light');
  });

  document.addEventListener('keydown', function (event) {
    var k = event.key.toLowerCase();
    if (event.key === 'ArrowRight') state.selected.c = (state.selected.c + 1) % COLS;
    else if (event.key === 'ArrowLeft') state.selected.c = (state.selected.c - 1 + COLS) % COLS;
    else if (event.key === 'ArrowDown') state.selected.r = (state.selected.r + 1) % ROWS;
    else if (event.key === 'ArrowUp') state.selected.r = (state.selected.r - 1 + ROWS) % ROWS;
    else if (event.code === 'Space') {
      event.preventDefault();
      toggleBay(state.selected.r, state.selected.c);
    } else if (event.key === 'Enter') {
      verifyRig();
    } else if (k === 'p') {
      togglePause();
    } else if (k === 'r') {
      startGame();
    }
  });

  syncHud();
  render();
})();
