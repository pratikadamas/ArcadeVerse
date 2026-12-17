(function () {
  'use strict';

  const canvas = document.getElementById('et-canvas');
  const ctx = canvas.getContext('2d');
  const mapEl = document.getElementById('et-map');
  const inkEl = document.getElementById('et-ink');
  const modal = document.getElementById('et-modal');

  const COLS = 38;
  const ROWS = 19;
  let map = 1;
  let ink = 100;
  let drawing = false;
  let grid = new Uint8Array(COLS * ROWS); // 0=parchment, 1=ember, 2=water-ink, 3=ash

  function resetMap() {
    ink = 100;
    grid.fill(0);
    for (let r = 6; r < 13; r++) grid[r * COLS + 2] = 1;
  }

  let frameCount = 0;
  function tick() {
    if (++frameCount % 8 === 0) {
      const next = new Uint8Array(grid);
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          const i = r * COLS + c;
          if (grid[i] === 1) {
            next[i] = 3;
            const dirs = [[1, 0], [0, 1], [0, -1]];
            for (const [dc, dr] of dirs) {
              const nc = c + dc;
              const nr = r + dr;
              if (nc >= 0 && nc < COLS && nr >= 0 && nr < ROWS) {
                const ni = nr * COLS + nc;
                if (grid[ni] === 0) next[ni] = 1;
              }
            }
          }
        }
      }
      grid = next;
    }

    const cw = canvas.width / COLS;
    const ch = canvas.height / ROWS;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const v = grid[r * COLS + c];
        if (v === 1) ctx.fillStyle = '#f97316';
        else if (v === 2) ctx.fillStyle = '#38bdf8';
        else if (v === 3) ctx.fillStyle = '#1c1917';
        else continue;
        ctx.fillRect(c * cw, r * ch, cw, ch);
      }
    }

    // Sigil
    ctx.fillStyle = '#34d399';
    ctx.beginPath();
    ctx.arc(canvas.width - 40, canvas.height / 2, 14, 0, Math.PI * 2);
    ctx.fill();

    mapEl.textContent = `Map ${map} / 10`;
    inkEl.textContent = `Water-Ink: ${Math.round(ink)}%`;
    requestAnimationFrame(tick);
  }

  function paintInk(e) {
    if (ink <= 0) return;
    const rect = canvas.getBoundingClientRect();
    const c = Math.floor(((e.clientX - rect.left) / rect.width) * COLS);
    const r = Math.floor(((e.clientY - rect.top) / rect.height) * ROWS);
    if (c >= 0 && c < COLS && r >= 0 && r < ROWS && grid[r * COLS + c] === 0) {
      grid[r * COLS + c] = 2;
      ink = Math.max(0, ink - 2);
    }
  }

  canvas.addEventListener('pointerdown', (e) => { drawing = true; paintInk(e); });
  canvas.addEventListener('pointermove', (e) => { if (drawing) paintInk(e); });
  window.addEventListener('pointerup', () => { drawing = false; });

  document.getElementById('et-next-btn').addEventListener('click', () => { map = (map % 10) + 1; resetMap(); });
  document.getElementById('et-reset-btn').addEventListener('click', resetMap);
  document.getElementById('et-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('et-close-modal').addEventListener('click', () => { modal.hidden = true; });
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); document.getElementById('et-next-btn').click(); }
    else if (e.key === 'Escape') modal.hidden = true;
  });

  resetMap();
  tick();
})();
