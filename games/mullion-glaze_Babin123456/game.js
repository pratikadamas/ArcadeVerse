(() => {
  const canvas = document.getElementById('glazeCanvas');
  const ctx = canvas.getContext('2d');
  const winEl = document.getElementById('winDisplay');
  const fitEl = document.getElementById('fitDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const gapSlider = document.getElementById('gapSlider');
  const puttySlider = document.getElementById('puttySlider');
  const gapVal = document.getElementById('gapVal');
  const puttyVal = document.getElementById('puttyVal');
  const beadBtn = document.getElementById('beadBtn');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  const W = canvas.width;
  const H = canvas.height;
  let winIdx = 1;
  let score = 0;

  function isFitOk() {
    const gap = parseFloat(gapSlider.value);
    const putty = parseInt(puttySlider.value, 10);
    return gap >= 2.0 && gap <= 3.0 && putty >= 40 && putty <= 50;
  }

  function updateHud() {
    const ok = isFitOk();
    winEl.textContent = `${winIdx} / 10`;
    fitEl.textContent = ok ? 'Clean Bead' : 'Check Gap/Bevel';
    fitEl.style.color = ok ? '#4ade80' : '#f87171';
    scoreEl.textContent = `${score}`;
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    const cx = W / 2;
    const cy = H / 2;
    const ok = isFitOk();

    // Stone mullion frame
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 14;
    ctx.strokeRect(cx - 170, cy - 160, 340, 320);

    // Diamond-quarry glass panes
    ctx.fillStyle = ok ? 'rgba(56, 189, 248, 0.25)' : 'rgba(245, 158, 11, 0.2)';
    ctx.strokeStyle = ok ? '#38bdf8' : '#f59e0b';
    ctx.lineWidth = 2;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const px = cx + dx * 95;
        const py = cy + dy * 90;
        ctx.beginPath();
        ctx.moveTo(px, py - 42);
        ctx.lineTo(px + 42, py);
        ctx.lineTo(px, py + 42);
        ctx.lineTo(px - 42, py);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }
  }

  function beadPane() {
    if (isFitOk()) {
      score += 120 + winIdx * 15;
      winIdx = winIdx >= 10 ? 1 : winIdx + 1;
    } else {
      score = Math.max(0, score - 25);
    }
    updateHud();
    draw();
  }

  gapSlider.addEventListener('input', () => { gapVal.textContent = parseFloat(gapSlider.value).toFixed(1); updateHud(); draw(); });
  puttySlider.addEventListener('input', () => { puttyVal.textContent = puttySlider.value; updateHud(); draw(); });
  beadBtn.addEventListener('click', beadPane);
  resetBtn.addEventListener('click', () => { winIdx = 1; score = 0; updateHud(); draw(); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); beadPane(); }
    if (e.key === 'Escape') helpModal.classList.add('hidden');
  });

  window.addEventListener('message', (e) => {
    if (e.data && e.data.type === 'ARCADEVERSE_TEARDOWN') {
      helpModal.classList.add('hidden');
    }
  });

  updateHud();
  draw();
})();
