(() => {
  const canvas = document.getElementById('quarryCanvas');
  const ctx = canvas.getContext('2d');
  const levelEl = document.getElementById('levelDisplay');
  const evenEl = document.getElementById('evenDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const strikeBtn = document.getElementById('strikeBtn');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  const W = canvas.width;
  const H = canvas.height;
  let level = 1;
  let score = 0;
  let wedges = [];
  let targetDepth = 6;

  function setupLevel(lvl) {
    const count = 4 + (lvl % 4);
    wedges = [];
    for (let i = 0; i < count; i++) wedges.push(i % 2);
    targetDepth = 5 + Math.floor(lvl / 2);
    updateHud();
    draw();
  }

  function getEvenness() {
    const min = Math.min(...wedges);
    const max = Math.max(...wedges);
    return Math.max(0, 100 - (max - min) * 20);
  }

  function updateHud() {
    const ev = getEvenness();
    levelEl.textContent = `${level} / 10`;
    evenEl.textContent = `${ev}%`;
    evenEl.style.color = ev >= 80 ? '#4ade80' : '#f87171';
    scoreEl.textContent = `${score}`;
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    // Granite block
    ctx.fillStyle = '#4b5563';
    ctx.fillRect(100, 180, W - 200, 210);
    ctx.strokeStyle = '#9ca3af';
    ctx.lineWidth = 2;
    ctx.strokeRect(100, 180, W - 200, 210);

    // Rift line
    ctx.strokeStyle = '#1f2937';
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(100, 235);
    ctx.lineTo(W - 100, 235);
    ctx.stroke();
    ctx.setLineDash([]);

    // Plug-and-feather wedges
    const step = (W - 280) / Math.max(1, wedges.length - 1);
    wedges.forEach((d, i) => {
      const wx = 140 + i * step;
      const wy = 115 + d * 10;
      ctx.fillStyle = d >= targetDepth ? '#4ade80' : '#f59e0b';
      ctx.beginPath();
      ctx.moveTo(wx - 14, wy);
      ctx.lineTo(wx + 14, wy);
      ctx.lineTo(wx + 6, wy + 75);
      ctx.lineTo(wx - 6, wy + 75);
      ctx.closePath();
      ctx.fill();
    });
  }

  function checkSplit() {
    if (wedges.every((d) => d >= targetDepth)) {
      score += 100 + getEvenness();
      level = level >= 10 ? 1 : level + 1;
      setupLevel(level);
    } else {
      updateHud();
      draw();
    }
  }

  canvas.addEventListener('click', (e) => {
    const rect = canvas.getBoundingClientRect();
    const mx = ((e.clientX - rect.left) / rect.width) * W;
    const step = (W - 280) / Math.max(1, wedges.length - 1);
    let best = 0;
    let bestDist = Infinity;
    wedges.forEach((_, i) => {
      const d = Math.abs(mx - (140 + i * step));
      if (d < bestDist) { bestDist = d; best = i; }
    });
    wedges[best] = Math.min(targetDepth + 2, wedges[best] + 1);
    checkSplit();
  });

  strikeBtn.addEventListener('click', () => {
    wedges = wedges.map((d) => Math.min(targetDepth + 2, d + 1));
    checkSplit();
  });
  resetBtn.addEventListener('click', () => { level = 1; score = 0; setupLevel(1); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); strikeBtn.click(); }
    if (e.key === 'Escape') helpModal.classList.add('hidden');
  });
  window.addEventListener('message', (e) => {
    if (e.data && e.data.type === 'ARCADEVERSE_TEARDOWN') helpModal.classList.add('hidden');
  });

  setupLevel(1);
})();
