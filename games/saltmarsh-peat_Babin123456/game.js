(() => {
  const canvas = document.getElementById('marshCanvas');
  const ctx = canvas.getContext('2d');
  const tideEl = document.getElementById('tideDisplay');
  const attenEl = document.getElementById('attenDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const grassSlider = document.getElementById('grassSlider');
  const grassVal = document.getElementById('grassVal');
  const surgeBtn = document.getElementById('surgeBtn');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  const W = canvas.width;
  const H = canvas.height;
  let tide = 1;
  let score = 0;

  function getAttenuation() {
    const grass = parseInt(grassSlider.value, 10);
    return Math.max(10, Math.min(99, Math.round(grass * 1.15 - tide * 2.5)));
  }

  function updateHud() {
    const a = getAttenuation();
    tideEl.textContent = `${tide} / 10`;
    attenEl.textContent = `${a}%`;
    attenEl.style.color = a >= 70 ? '#4ade80' : '#f87171';
    scoreEl.textContent = `${score}`;
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    // Peat marsh platform
    ctx.fillStyle = '#3f2e1d';
    ctx.fillRect(140, 290, 620, 120);

    // Cordgrass stems
    const stems = Math.floor(parseInt(grassSlider.value, 10) * 0.6);
    ctx.strokeStyle = '#10b981';
    ctx.lineWidth = 3;
    for (let i = 0; i < stems; i++) {
      const x = 160 + (i / Math.max(1, stems)) * 580;
      ctx.beginPath();
      ctx.moveTo(x, 290);
      ctx.lineTo(x + 6, 225);
      ctx.stroke();
    }
  }

  function weatherSurge() {
    const a = getAttenuation();
    if (a >= 70) {
      score += a + tide * 15;
      tide = tide >= 10 ? 1 : tide + 1;
    } else {
      score = Math.max(0, score - 25);
    }
    updateHud();
    draw();
  }

  grassSlider.addEventListener('input', () => { grassVal.textContent = grassSlider.value; updateHud(); draw(); });
  surgeBtn.addEventListener('click', weatherSurge);
  resetBtn.addEventListener('click', () => { tide = 1; score = 0; updateHud(); draw(); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); weatherSurge(); }
    if (e.key === 'Escape') helpModal.classList.add('hidden');
  });

  updateHud();
  draw();
})();
