(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.WfcTileSolver = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  // Socket format: [N, E, S, W]
  const TILES = [
    { id: 'blank', sockets: [0, 0, 0, 0] },
    { id: 'v_line', sockets: [1, 0, 1, 0] },
    { id: 'h_line', sockets: [0, 1, 0, 1] },
    { id: 'cross', sockets: [1, 1, 1, 1] },
    { id: 'corner_ne', sockets: [1, 1, 0, 0] },
    { id: 'corner_se', sockets: [0, 1, 1, 0] },
    { id: 'corner_sw', sockets: [0, 0, 1, 1] },
    { id: 'corner_nw', sockets: [1, 0, 0, 1] }
  ];

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function solveWfc(cols, rows, seed = 42) {
    const rng = mulberry32(seed);
    const total = cols * rows;
    const grid = Array.from({ length: total }, () => TILES.map((_, i) => i));
    const dirs = [
      { dx: 0, dy: -1, mySide: 0, oppSide: 2 },
      { dx: 1, dy: 0, mySide: 1, oppSide: 3 },
      { dx: 0, dy: 1, mySide: 2, oppSide: 0 },
      { dx: -1, dy: 0, mySide: 3, oppSide: 1 }
    ];

    function propagate(startIdx) {
      const queue = [startIdx];
      while (queue.length > 0) {
        const idx = queue.shift();
        const x = idx % cols;
        const y = Math.floor(idx / cols);
        const options = grid[idx];
        for (const d of dirs) {
          const nx = x + d.dx;
          const ny = y + d.dy;
          if (nx < 0 || nx >= cols || ny < 0 || ny >= rows) continue;
          const nIdx = ny * cols + nx;
          const allowed = new Set(options.map((ti) => TILES[ti].sockets[d.mySide]));
          const filtered = grid[nIdx].filter((nti) => allowed.has(TILES[nti].sockets[d.oppSide]));
          if (filtered.length === 0) return false;
          if (filtered.length < grid[nIdx].length) {
            grid[nIdx] = filtered;
            queue.push(nIdx);
          }
        }
      }
      return true;
    }

    while (true) {
      let minIdx = -1;
      let minLen = Infinity;
      for (let i = 0; i < total; i++) {
        if (grid[i].length > 1 && grid[i].length < minLen) {
          minLen = grid[i].length;
          minIdx = i;
        }
      }
      if (minIdx === -1) break;
      const pick = grid[minIdx][Math.floor(rng() * grid[minIdx].length)];
      grid[minIdx] = [pick];
      if (!propagate(minIdx)) return solveWfc(cols, rows, seed + 1);
    }

    return grid.map((cell) => TILES[cell[0]]);
  }

  function validateBoard(board, cols, rows) {
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const cur = board[y * cols + x];
        if (x + 1 < cols && cur.sockets[1] !== board[y * cols + x + 1].sockets[3]) return false;
        if (y + 1 < rows && cur.sockets[2] !== board[(y + 1) * cols + x].sockets[0]) return false;
      }
    }
    return true;
  }

  function mount(container) {
    if (!container || typeof document === 'undefined') return null;
    container.innerHTML = `
      <div class="av-wfc-lab">
        <div class="av-wfc-header">
          <h3>Wave Function Collapse (WFC) Tilemap Solver</h3>
          <button type="button" id="wfc-gen">Generate New Seed</button>
        </div>
        <canvas id="wfc-canvas" width="400" height="400"></canvas>
      </div>
    `;
    const canvas = container.querySelector('#wfc-canvas');
    const ctx = canvas.getContext('2d');
    let seed = 101;

    function render() {
      const cols = 8, rows = 8, cell = 50;
      const board = solveWfc(cols, rows, seed);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      board.forEach((tile, i) => {
        const x = (i % cols) * cell;
        const y = Math.floor(i / cols) * cell;
        const cx = x + cell / 2;
        const cy = y + cell / 2;
        ctx.strokeStyle = '#1e293b';
        ctx.strokeRect(x, y, cell, cell);
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 4;
        if (tile.sockets[0]) { ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx, y); ctx.stroke(); }
        if (tile.sockets[1]) { ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(x + cell, cy); ctx.stroke(); }
        if (tile.sockets[2]) { ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx, y + cell); ctx.stroke(); }
        if (tile.sockets[3]) { ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(x, cy); ctx.stroke(); }
      });
    }

    container.querySelector('#wfc-gen').addEventListener('click', () => { seed += 7; render(); });
    render();
    return { render };
  }

  return { TILES, solveWfc, validateBoard, mount };
}));
