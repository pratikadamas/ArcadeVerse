(function () {
  'use strict';

  var STORAGE_KEY = 'arcadeverse:harbor-channel-sweep:best';
  var COLS = 5;
  var ROWS = 4;
  var canvas = document.getElementById('game-canvas');
  var ctx = canvas.getContext('2d');

  var el = {
    score: document.getElementById('hud-score'),
    best: document.getElementById('hud-best'),
    level: document.getElementById('hud-level'),
    sweeps: document.getElementById('hud-sweeps'),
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
    sector: 1,
    sweepsLeft: 10,
    snagsTotal: 2,
    snagsFound: 0,
    selected: { r: 0, c: 0 },
    grid: [],
    rafId: null
  };

  function setupSector(num) {
    state.sector = num;
    state.snagsTotal = Math.min(4, 1 + Math.ceil(num / 2));
    state.snagsFound = 0;
    state.sweepsLeft = 10 + state.snagsTotal;
    state.grid = [];
    for (var r = 0; r < ROWS; r++) {
      var row = [];
      for (var c = 0; c < COLS; c++) {
        row.push({ snag: false, swept: false, dist: 0 });
      }
      state.grid.push(row);
    }
    var placed = 0;
    while (placed < state.snagsTotal) {
      var rr = Math.floor(Math.random() * ROWS);
      var cc = Math.floor(Math.random() * COLS);
      if (!state.grid[rr][cc].snag) {
        state.grid[rr][cc].snag = true;
        placed += 1;
      }
    }
    state.selected = { r: 0, c: 0 };
    el.status.textContent = 'Sector ' + num + ': Locate ' + state.snagsTotal + ' submerged snag(s).';
    syncHud();
  }

  function nearestSnagDistance(r, c) {
    var best = 99;
    for (var rr = 0; rr < ROWS; rr++) {
      for (var cc = 0; cc < COLS; cc++) {
        if (state.grid[rr][cc].snag && !state.grid[rr][cc].swept) {
          var d = Math.abs(rr - r) + Math.abs(cc - c);
          if (d < best) best = d;
        }
      }
    }
    return best;
  }

  function syncHud() {
    el.score.textContent = String(state.score);
    el.best.textContent = String(state.best);
    el.level.textContent = String(state.sector);
    el.sweeps.textContent = String(state.sweepsLeft);
    el.overlayStart.classList.toggle('hidden', state.mode !== 'start');
    el.overlayPause.classList.toggle('hidden', state.mode !== 'paused');
    el.overlayGameOver.classList.toggle('hidden', state.mode !== 'gameover');
  }

  function sweepCell(r, c) {
    if (state.mode !== 'playing') return;
    var cell = state.grid[r][c];
    if (cell.swept) return;

    cell.swept = true;
    state.sweepsLeft -= 1;

    if (cell.snag) {
      state.snagsFound += 1;
      state.score += 120;
      if (state.snagsFound >= state.snagsTotal) {
        state.score += state.sweepsLeft * 20;
        if (state.score > state.best) {
          state.best = state.score;
          writeBest(state.best);
        }
        el.status.textContent = 'Channel cleared! All snags located.';
        setupSector(state.sector + 1);
        return;
      }
      el.status.textContent = 'Snag located! ' + (state.snagsTotal - state.snagsFound) + ' remaining.';
    } else {
      cell.dist = nearestSnagDistance(r, c);
      el.status.textContent = 'Clear water. Nearest snag is ' + cell.dist + ' cell(s) away.';
    }

    if (state.sweepsLeft <= 0 && state.snagsFound < state.snagsTotal) {
      state.mode = 'gameover';
      el.gameoverSummary.textContent = 'Final Score: ' + state.score + ' (Best: ' + state.best + ')';
    }
    syncHud();
  }

  function startGame() {
    state.mode = 'playing';
    state.score = 0;
    setupSector(1);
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

    ctx.fillStyle = '#091829';
    ctx.fillRect(0, 0, w, h);

    var cellW = 112;
    var cellH = 70;
    var startX = (w - COLS * cellW) / 2;
    var startY = 66;

    // Twin launches wire-bar above selected column
    var selX = startX + state.selected.c * cellW + cellW / 2;
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(selX - 38, 22, 18, 12);
    ctx.fillRect(selX + 20, 22, 18, 12);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(selX - 29, 34);
    ctx.lineTo(selX - 29, startY - 6);
    ctx.moveTo(selX + 29, 34);
    ctx.lineTo(selX + 29, startY - 6);
    ctx.stroke();

    for (var r = 0; r < ROWS; r++) {
      for (var c = 0; c < COLS; c++) {
        var x = startX + c * cellW + 4;
        var y = startY + r * cellH + 4;
        var cw = cellW - 8;
        var ch = cellH - 8;
        var cell = state.grid[r][c];
        var isSel = state.selected.r === r && state.selected.c === c;

        if (cell.swept) {
          ctx.fillStyle = cell.snag ? '#991b1b' : '#0c4a6e';
        } else {
          ctx.fillStyle = '#1e293b';
        }
        ctx.fillRect(x, y, cw, ch);
        ctx.strokeStyle = isSel ? '#f59e0b' : '#334155';
        ctx.lineWidth = isSel ? 3 : 2;
        ctx.strokeRect(x, y, cw, ch);

        ctx.fillStyle = '#f8fafc';
        ctx.font = 'bold 16px system-ui, sans-serif';
        ctx.textAlign = 'center';
        if (cell.swept) {
          ctx.fillText(cell.snag ? 'SNAG' : String(cell.dist), x + cw / 2, y + ch / 2 + 6);
        }
      }
    }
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
    var cellW = 112;
    var cellH = 70;
    var startX = (canvas.width - COLS * cellW) / 2;
    var startY = 66;
    var c = Math.floor((x - startX) / cellW);
    var r = Math.floor((y - startY) / cellH);
    if (r >= 0 && r < ROWS && c >= 0 && c < COLS) {
      state.selected = { r: r, c: c };
      sweepCell(r, c);
    }
  });

  document.getElementById('btn-start').addEventListener('click', startGame);
  document.getElementById('btn-retry').addEventListener('click', startGame);
  document.getElementById('btn-restart').addEventListener('click', startGame);
  document.getElementById('btn-pause').addEventListener('click', togglePause);
  document.getElementById('btn-resume').addEventListener('click', togglePause);
  document.getElementById('btn-sweep').addEventListener('click', function () {
    sweepCell(state.selected.r, state.selected.c);
  });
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
      sweepCell(state.selected.r, state.selected.c);
    } else if (k === 'p') togglePause();
    else if (k === 'r') startGame();
  });

  syncHud();
  render();
})();
