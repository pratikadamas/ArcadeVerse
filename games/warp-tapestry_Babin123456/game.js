(() => {
  const canvas = document.getElementById('loomCanvas');
  const ctx = canvas.getContext('2d');
  const levelEl = document.getElementById('levelDisplay');
  const matchEl = document.getElementById('matchDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const colorBtn = document.getElementById('colorBtn');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  const W = canvas.width;
  const H = canvas.height;
  const COLORS = ['#334155', '#d97706', '#0284c7', '#be123c'];
  const SIZE = 4;
  let level = 1;
  let score = 0;
  let activeColor = 1;
  let target = [];
  let grid = [];

  function setupLevel(lvl) {
    target = [];
    grid = [];
    for (let i = 0; i < SIZE * SIZE; i++) {
      target.push((i + lvl) % COLORS.length);
      grid.push(0);
    }
    updateHud();
    draw();
  }

  function getMatchPct() {
    let ok = 0;
    for (let i = 0; i < target.length; i++) if (target[i] === grid[i]) ok++;
    return Math.round((ok / target.length) * 100);
  }

  function updateHud() {
    const pct = getMatchPct();
    levelEl.textContent = `${level} / 10`;
    matchEl.textContent = `${pct}%`;
    scoreEl.textContent = `${score}`;
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    const cell = 72;
    const gap = 8;
    const leftX = 100;
    const rightX = 500;
    const topY = 75;

    ctx.fillStyle = '#c7b2a3';
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText('Target Cartoon', leftX, 55);
    ctx.fillText('Your Loom', rightX, 55);

    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        const idx = r * SIZE + c;
        ctx.fillStyle = COLORS[target[idx]];
        ctx.fillRect(leftX + c * (cell + gap), topY + r * (cell + gap), cell, cell);
        ctx.fillStyle = COLORS[grid[idx]];
        ctx.fillRect(rightX + c * (cell + gap), topY + r * (cell + gap), cell, cell);
      }
    }
  }

  canvas.addEventListener('click', (e) => {
    const rect = canvas.getBoundingClientRect();
    const mx = ((e.clientX - rect.left) / rect.width) * W;
    const my = ((e.clientY - rect.top) / rect.height) * H;
    const cell = 72, gap = 8, rightX = 500, topY = 75;
    const c = Math.floor((mx - rightX) / (cell + gap));
    const r = Math.floor((my - topY) / (cell + gap));
    if (c >= 0 && c < SIZE && r >= 0 && r < SIZE) {
      grid[r * SIZE + c] = activeColor;
      if (getMatchPct() === 100) {
        score += 150 + level * 20;
        level = level >= 10 ? 1 : level + 1;
        setupLevel(level);
      } else {
        updateHud();
        draw();
      }
    }
  });

  colorBtn.addEventListener('click', () => {
    activeColor = (activeColor + 1) % COLORS.length;
    colorBtn.textContent = `Cycle Bobbin Color (${activeColor + 1}/${COLORS.length})`;
  });
  resetBtn.addEventListener('click', () => { level = 1; score = 0; setupLevel(1); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') helpModal.classList.add('hidden');
  });
  window.addEventListener('message', (e) => {
    if (e.data && e.data.type === 'ARCADEVERSE_TEARDOWN') helpModal.classList.add('hidden');
  });

  setupLevel(1);
})();
