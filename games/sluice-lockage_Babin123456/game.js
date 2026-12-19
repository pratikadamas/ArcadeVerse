(() => {
  const canvas = document.getElementById('canalCanvas');
  const ctx = canvas.getContext('2d');
  const levelEl = document.getElementById('levelDisplay');
  const chamberEl = document.getElementById('chamberDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const fillBtn = document.getElementById('fillBtn');
  const drainBtn = document.getElementById('drainBtn');
  const advanceBtn = document.getElementById('advanceBtn');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  const W = canvas.width;
  const H = canvas.height;
  let level = 1;
  let score = 0;
  let bargeStage = 0; // 0: Lower Reach, 1: Chamber 1, 2: Chamber 2
  let c1Water = 330;
  let c2Water = 240;
  const LOWER_Y = 330;
  const MID_Y = 240;
  const UPPER_Y = 150;

  function setupLevel() {
    bargeStage = 0;
    c1Water = LOWER_Y;
    c2Water = MID_Y;
    updateHud();
    draw();
  }

  function updateHud() {
    levelEl.textContent = `${level} / 10`;
    chamberEl.textContent = bargeStage === 0 ? 'Lower Reach' : bargeStage === 1 ? 'Chamber 1' : 'Chamber 2';
    scoreEl.textContent = `${score}`;
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);

    // Canal reaches & chambers
    const sections = [
      { x: 0, w: 220, y: LOWER_Y },
      { x: 220, w: 230, y: c1Water },
      { x: 450, w: 230, y: c2Water },
      { x: 680, w: 220, y: UPPER_Y }
    ];

    sections.forEach((s) => {
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(s.x, s.y, s.w, H - s.y);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(s.x + s.w, s.y);
      ctx.stroke();
    });

    // Lock walls & miter gates
    [220, 450, 680].forEach((gx) => {
      ctx.fillStyle = '#334155';
      ctx.fillRect(gx - 6, 110, 12, H - 110);
    });

    // Barge
    const bx = bargeStage === 0 ? 110 : bargeStage === 1 ? 335 : 565;
    const by = (bargeStage === 0 ? LOWER_Y : bargeStage === 1 ? c1Water : c2Water) - 22;
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(bx - 42, by, 84, 24);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(bx - 18, by - 14, 36, 14);
  }

  function advanceBarge() {
    if (bargeStage === 0 && Math.abs(c1Water - LOWER_Y) <= 8) {
      bargeStage = 1;
      score += 50;
    } else if (bargeStage === 1 && Math.abs(c1Water - c2Water) <= 8) {
      bargeStage = 2;
      score += 75;
    } else if (bargeStage === 2 && Math.abs(c2Water - UPPER_Y) <= 8) {
      score += 120 + level * 15;
      level = level >= 10 ? 1 : level + 1;
      setupLevel();
      return;
    }
    updateHud();
    draw();
  }

  fillBtn.addEventListener('click', () => {
    if (bargeStage <= 1) c1Water = Math.max(UPPER_Y, c1Water - 30);
    else c2Water = Math.max(UPPER_Y, c2Water - 30);
    draw();
  });

  drainBtn.addEventListener('click', () => {
    if (bargeStage <= 1) c1Water = Math.min(LOWER_Y, c1Water + 30);
    else c2Water = Math.min(LOWER_Y, c2Water + 30);
    draw();
  });

  advanceBtn.addEventListener('click', advanceBarge);
  resetBtn.addEventListener('click', () => { score = 0; level = 1; setupLevel(); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); advanceBarge(); }
    if (e.key === 'Escape') helpModal.classList.add('hidden');
  });

  setupLevel();
})();
