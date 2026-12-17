(function () {
  'use strict';

  const canvas = document.getElementById('fp-canvas');
  const ctx = canvas.getContext('2d');
  const mazeEl = document.getElementById('fp-maze');
  const heatEl = document.getElementById('fp-heat');
  const modal = document.getElementById('fp-modal');

  const COLS = 19;
  const ROWS = 10;
  let pane = 1;
  let heat = 100;
  let orb = { c: 1, r: 5 };
  let frost = new Uint8Array(COLS * ROWS);

  function resetPane() {
    heat = 100;
    orb = { c: 1, r: 5 };
    frost.fill(1);
    frost[orb.r * COLS + orb.c] = 0;
  }

  function draw() {
    const cw = canvas.width / COLS;
    const ch = canvas.height / ROWS;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (frost[r * COLS + c]) {
          ctx.fillStyle = 'rgba(186, 230, 253, 0.35)';
          ctx.fillRect(c * cw + 2, r * ch + 2, cw - 4, ch - 4);
        }
      }
    }

    // Exit
    ctx.fillStyle = '#34d399';
    ctx.fillRect((COLS - 2) * cw + 4, 4 * ch + 4, cw - 8, ch - 8);

    // Warm orb
    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.arc((orb.c + 0.5) * cw, (orb.r + 0.5) * ch, 12, 0, Math.PI * 2);
    ctx.fill();

    mazeEl.textContent = `Pane ${pane} / 10`;
    heatEl.textContent = `Heat: ${Math.round(heat)}%`;
  }

  function move(dc, dr) {
    const nc = Math.max(0, Math.min(COLS - 1, orb.c + dc));
    const nr = Math.max(0, Math.min(ROWS - 1, orb.r + dr));
    orb.c = nc;
    orb.r = nr;
    if (frost[nr * COLS + nc]) {
      frost[nr * COLS + nc] = 0;
      heat = Math.max(0, heat - 4);
    }
    if (orb.c === COLS - 2 && orb.r === 4) {
      pane = (pane % 10) + 1;
      resetPane();
    } else if (heat <= 0) {
      resetPane();
    }
    draw();
  }

  document.getElementById('fp-reset-btn').addEventListener('click', resetPane);
  document.getElementById('fp-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('fp-close-modal').addEventListener('click', () => { modal.hidden = true; });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'w' || e.key === 'W' || e.key === 'ArrowUp') move(0, -1);
    else if (e.key === 's' || e.key === 'S' || e.key === 'ArrowDown') move(0, 1);
    else if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') move(-1, 0);
    else if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') move(1, 0);
    else if (e.key === 'Escape') modal.hidden = true;
  });

  resetPane();
  draw();
})();
