(() => {
  const canvas = document.getElementById('map-canvas');
  const ctx = canvas.getContext('2d');
  const pCanvas = document.getElementById('profile-canvas');
  const pCtx = pCanvas.getContext('2d');

  const LEVELS = Array.from({ length: 12 }, (_, i) => ({
    id: i + 1,
    peakX: 280 + (i % 4) * 70,
    peakY: 220 + (i % 3) * 40,
    spread: 110 + (i % 3) * 20,
  }));

  const state = {
    levelIdx: 0,
    strokes: [],
    drawing: false,
    won: false,
  };

  const els = {
    level: document.getElementById('hud-level'),
    acc: document.getElementById('hud-acc'),
    ctrlElev: document.getElementById('ctrl-elev'),
    btnCheck: document.getElementById('btn-check'),
    btnClear: document.getElementById('btn-clear'),
    btnNext: document.getElementById('btn-next'),
    btnHelp: document.getElementById('btn-help'),
    btnCloseHelp: document.getElementById('btn-close-help'),
    helpModal: document.getElementById('help-modal'),
    status: document.getElementById('status-banner'),
  };

  function elevationAt(x, y, lv) {
    const d = Math.hypot(x - lv.peakX, y - lv.peakY);
    return Math.round(350 * Math.exp(-(d * d) / (2 * lv.spread * lv.spread)));
  }

  function loadLevel(idx) {
    state.levelIdx = idx;
    state.strokes = [];
    state.won = false;
    els.btnNext.disabled = true;
    els.acc.textContent = '0%';
    els.status.textContent = 'Sketch contour lines around matching spot-heights.';
    draw();
  }

  canvas.addEventListener('pointerdown', (e) => {
    state.drawing = true;
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((e.clientY - rect.top) / rect.height) * canvas.height;
    state.strokes.push({ elev: parseInt(els.ctrlElev.value, 10), pts: [{ x, y }] });
    draw();
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!state.drawing) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((e.clientY - rect.top) / rect.height) * canvas.height;
    state.strokes[state.strokes.length - 1].pts.push({ x, y });
    draw();
  });

  window.addEventListener('pointerup', () => { state.drawing = false; });

  els.btnClear.addEventListener('click', () => {
    state.strokes = [];
    draw();
  });

  els.btnCheck.addEventListener('click', () => {
    const lv = LEVELS[state.levelIdx];
    let totalPts = 0;
    let goodPts = 0;
    for (const s of state.strokes) {
      for (const p of s.pts) {
        totalPts++;
        if (Math.abs(elevationAt(p.x, p.y, lv) - s.elev) <= 45) goodPts++;
      }
    }
    const acc = totalPts > 0 ? Math.round((goodPts / totalPts) * 100) : 0;
    els.acc.textContent = `${acc}%`;
    if (acc >= 70 && state.strokes.length >= 1) {
      state.won = true;
      els.btnNext.disabled = state.levelIdx >= LEVELS.length - 1;
      els.status.textContent = `Contours verified (${acc}% accuracy)!`;
    } else {
      els.status.textContent = `Accuracy ${acc}%. Align contours closer to matching spot-heights.`;
    }
  });

  els.btnNext.addEventListener('click', () => {
    if (state.levelIdx < LEVELS.length - 1) loadLevel(state.levelIdx + 1);
  });
  els.btnHelp.addEventListener('click', () => els.helpModal.classList.remove('hidden'));
  els.btnCloseHelp.addEventListener('click', () => els.helpModal.classList.add('hidden'));

  function draw() {
    const lv = LEVELS[state.levelIdx];
    els.level.textContent = `${lv.id} / ${LEVELS.length}`;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#0a100d';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Spot heights
    ctx.font = '12px monospace';
    for (let y = 60; y <= 440; y += 75) {
      for (let x = 70; x <= 690; x += 95) {
        const el = elevationAt(x, y, lv);
        ctx.fillStyle = el >= 250 ? '#fbbf24' : el >= 150 ? '#34d399' : '#64748b';
        ctx.fillText(String(el), x, y);
      }
    }

    // Strokes
    const colors = { 100: '#38bdf8', 200: '#34d399', 300: '#fbbf24' };
    for (const s of state.strokes) {
      ctx.strokeStyle = colors[s.elev] || '#34d399';
      ctx.lineWidth = 3;
      ctx.beginPath();
      s.pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.stroke();
    }

    // Cross-section profile
    pCtx.fillStyle = '#0a100d';
    pCtx.fillRect(0, 0, pCanvas.width, pCanvas.height);
    pCtx.strokeStyle = '#34d399';
    pCtx.lineWidth = 2;
    pCtx.beginPath();
    for (let x = 0; x < pCanvas.width; x += 4) {
      const worldX = (x / pCanvas.width) * canvas.width;
      const el = elevationAt(worldX, lv.peakY, lv);
      const py = pCanvas.height - 15 - (el / 380) * 110;
      if (x === 0) pCtx.moveTo(x, py);
      else pCtx.lineTo(x, py);
    }
    pCtx.stroke();
  }

  loadLevel(0);
})();
