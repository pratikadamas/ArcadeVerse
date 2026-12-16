(function () {
  'use strict';

  const canvas = document.getElementById('ds-canvas');
  const ctx = canvas.getContext('2d');
  const levelEl = document.getElementById('ds-level');
  const stabilityEl = document.getElementById('ds-stability');
  const modal = document.getElementById('ds-modal');

  const COLS = 10;
  const ROWS = 6;
  const LEVELS = [
    { name: 'Pennine Pasture', targetCourses: 4, thrust: 0.25 },
    { name: 'Terraced Slope', targetCourses: 4, thrust: 0.32 },
    { name: 'Stile Step', targetCourses: 5, thrust: 0.38 },
    { name: 'Cheek-End Gate', targetCourses: 5, thrust: 0.42 },
    { name: 'Moorland Dyke', targetCourses: 5, thrust: 0.48 },
    { name: 'Frost-Heave Bank', targetCourses: 5, thrust: 0.52 },
    { name: 'Limestone Crag', targetCourses: 6, thrust: 0.56 },
    { name: 'Gritstone Ridge', targetCourses: 6, thrust: 0.60 },
    { name: 'Storm Culvert', targetCourses: 6, thrust: 0.65 },
    { name: 'Master Batter Wall', targetCourses: 6, thrust: 0.72 }
  ];

  let levelIdx = 0;
  let selectedType = 'field';
  let grid = Array.from({ length: ROWS }, () => Array(COLS).fill(null));

  function evaluateStability() {
    let score = 100;
    let throughCount = 0;
    let placed = 0;

    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const cell = grid[r][c];
        if (!cell) continue;
        placed++;
        if (cell.type === 'through') throughCount++;
        if (r > 0 && grid[r - 1][c] && grid[r - 1][c].seamRight && cell.seamRight) {
          score -= 12; // Running vertical joint penalty
        }
      }
    }
    if (placed > 4 && throughCount === 0) score -= 25;
    return Math.max(0, Math.min(100, score));
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const cw = canvas.width / COLS;
    const ch = canvas.height / ROWS;

    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const x = c * cw;
        const y = (ROWS - 1 - r) * ch;
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
        ctx.strokeRect(x, y, cw, ch);

        const cell = grid[r][c];
        if (!cell) continue;
        ctx.fillStyle = cell.type === 'through' ? '#0284c7' : cell.type === 'hearting' ? '#f59e0b' : '#64748b';
        ctx.fillRect(x + 3, y + 3, cw - 6, ch - 6);
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 3, y + 3, cw - 6, ch - 6);
      }
    }

    const stab = evaluateStability();
    levelEl.textContent = `Course ${levelIdx + 1} / ${LEVELS.length} (${LEVELS[levelIdx].name})`;
    stabilityEl.textContent = `Stability: ${stab}%`;
  }

  function placeAt(c, r) {
    if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return;
    if (selectedType === 'through' && c + 1 < COLS) {
      grid[r][c] = { type: 'through', seamRight: false };
      grid[r][c + 1] = { type: 'through', seamRight: true };
    } else {
      grid[r][c] = { type: selectedType, seamRight: true };
    }
    draw();
  }

  canvas.addEventListener('click', (e) => {
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((e.clientY - rect.top) / rect.height) * canvas.height;
    const c = Math.floor(x / (canvas.width / COLS));
    const r = ROWS - 1 - Math.floor(y / (canvas.height / ROWS));
    placeAt(c, r);
  });

  document.querySelectorAll('[data-stone]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-stone]').forEach((b) => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      selectedType = btn.dataset.stone;
    });
  });

  document.getElementById('ds-test-btn').addEventListener('click', () => {
    const stab = evaluateStability();
    if (stab >= 70) {
      levelIdx = (levelIdx + 1) % LEVELS.length;
      grid = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
    }
    draw();
  });

  document.getElementById('ds-reset-btn').addEventListener('click', () => {
    grid = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
    draw();
  });

  document.getElementById('ds-help-btn').addEventListener('click', () => { modal.hidden = false; });
  document.getElementById('ds-close-modal').addEventListener('click', () => { modal.hidden = true; });
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') {
      e.preventDefault();
      document.getElementById('ds-test-btn').click();
    } else if (e.key === 'Escape') {
      modal.hidden = true;
    }
  });

  draw();
})();
