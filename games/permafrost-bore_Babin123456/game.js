(() => {
  const canvas = document.getElementById('frostCanvas');
  const ctx = canvas.getContext('2d');
  const seasonEl = document.getElementById('seasonDisplay');
  const tempEl = document.getElementById('tempDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const finSlider = document.getElementById('finSlider');
  const finVal = document.getElementById('finVal');
  const freezeBtn = document.getElementById('freezeBtn');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  const W = canvas.width;
  const H = canvas.height;
  let season = 1;
  let score = 0;

  function getCoreTemp() {
    const fin = parseInt(finSlider.value, 10);
    return +(2.0 + season * 0.45 - fin * 0.11).toFixed(1);
  }

  function updateHud() {
    const t = getCoreTemp();
    seasonEl.textContent = `${season} / 10`;
    tempEl.textContent = `${t.toFixed(1)} C`;
    tempEl.style.color = t <= -2.0 ? '#4ade80' : '#f87171';
    scoreEl.textContent = `${score}`;
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    const t = getCoreTemp();
    // Active layer & permafrost
    ctx.fillStyle = '#57534e';
    ctx.fillRect(80, 140, W - 160, 70);
    ctx.fillStyle = t <= -2.0 ? '#0ea5e9' : '#78350f';
    ctx.fillRect(80, 210, W - 160, 190);

    // Steel pilings & thermosyphon pipes
    [260, 450, 640].forEach((px) => {
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(px - 14, 90, 28, 280);
    });
  }

  function lockPiling() {
    if (getCoreTemp() <= -2.0) {
      score += 110 + season * 15;
      season = season >= 10 ? 1 : season + 1;
    } else {
      score = Math.max(0, score - 25);
    }
    updateHud();
    draw();
  }

  finSlider.addEventListener('input', () => { finVal.textContent = finSlider.value; updateHud(); draw(); });
  freezeBtn.addEventListener('click', lockPiling);
  resetBtn.addEventListener('click', () => { season = 1; score = 0; updateHud(); draw(); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); lockPiling(); }
    if (e.key === 'Escape') helpModal.classList.add('hidden');
  });

  updateHud();
  draw();
})();
