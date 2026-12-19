(() => {
  const canvas = document.getElementById('netCanvas');
  const ctx = canvas.getContext('2d');
  const levelEl = document.getElementById('levelDisplay');
  const pctEl = document.getElementById('pctDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  const W = canvas.width;
  const H = canvas.height;
  let level = 1;
  let score = 0;
  let nodes = [];

  function setupLevel(lvl) {
    nodes = [];
    const cols = 7;
    const rows = 4;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const torn = ((r * 3 + c * 5 + lvl) % 4) === 0;
        nodes.push({
          x: 150 + c * 100,
          y: 110 + r * 80,
          torn
        });
      }
    }
    if (!nodes.some((n) => n.torn)) nodes[0].torn = true;
    updateHud();
    draw();
  }

  function updateHud() {
    const fixed = nodes.filter((n) => !n.torn).length;
    const pct = Math.round((fixed / Math.max(1, nodes.length)) * 100);
    levelEl.textContent = `${level} / 10`;
    pctEl.textContent = `${pct}%`;
    scoreEl.textContent = `${score}`;
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    nodes.forEach((n) => {
      ctx.beginPath();
      ctx.moveTo(n.x, n.y - 26);
      ctx.lineTo(n.x + 26, n.y);
      ctx.lineTo(n.x, n.y + 26);
      ctx.lineTo(n.x - 26, n.y);
      ctx.closePath();
      ctx.stroke();

      ctx.fillStyle = n.torn ? '#f59e0b' : '#4ade80';
      ctx.beginPath();
      ctx.arc(n.x, n.y, n.torn ? 12 : 6, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  canvas.addEventListener('click', (e) => {
    const rect = canvas.getBoundingClientRect();
    const mx = ((e.clientX - rect.left) / rect.width) * W;
    const my = ((e.clientY - rect.top) / rect.height) * H;
    nodes.forEach((n) => {
      if (n.torn && Math.hypot(mx - n.x, my - n.y) < 30) {
        n.torn = false;
        score += 30;
      }
    });
    if (nodes.every((n) => !n.torn)) {
      score += 100 + level * 15;
      level = level >= 10 ? 1 : level + 1;
      setupLevel(level);
    } else {
      updateHud();
      draw();
    }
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
