(() => {
  const canvas = document.getElementById('balerCanvas');
  const ctx = canvas.getContext('2d');
  const baleEl = document.getElementById('baleDisplay');
  const streakEl = document.getElementById('streakDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const tensionSlider = document.getElementById('tensionSlider');
  const tensionVal = document.getElementById('tensionVal');
  const tieBtn = document.getElementById('tieBtn');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  const W = canvas.width;
  const H = canvas.height;
  let bales = 0;
  let streak = 0;
  let score = 0;
  let phase = 0;
  let speed = 1.6;
  let lastTime = performance.now();

  function updateHud() {
    baleEl.textContent = `${bales} / 12`;
    streakEl.textContent = `${streak}`;
    scoreEl.textContent = `${score}`;
  }

  function tripKnotter() {
    const norm = (Math.sin(phase) + 1) / 2; // 0..1
    const tension = parseInt(tensionSlider.value, 10);
    const inZone = norm >= 0.40 && norm <= 0.60;
    const goodTension = tension >= 45 && tension <= 75;

    if (inZone && goodTension) {
      bales = bales >= 12 ? 1 : bales + 1;
      streak += 1;
      score += 100 + streak * 20;
      speed = Math.min(3.4, 1.6 + bales * 0.14);
    } else {
      streak = 0;
      score = Math.max(0, score - 25);
    }
    updateHud();
  }

  function draw(dt) {
    phase += speed * dt * 2.2;
    ctx.clearRect(0, 0, W, H);

    // Bale chamber
    ctx.fillStyle = '#1b2010';
    ctx.fillRect(100, 120, 700, 180);
    ctx.strokeStyle = '#4d5c28';
    ctx.lineWidth = 3;
    ctx.strokeRect(100, 120, 700, 180);

    // Hay bale blocks
    ctx.fillStyle = '#ca8a04';
    ctx.fillRect(130, 145, 220, 130);
    ctx.fillRect(370, 145, 220, 130);

    // Timing bar
    const barX = 150;
    const barW = 600;
    const barY = 355;
    ctx.fillStyle = '#262e14';
    ctx.fillRect(barX, barY, barW, 24);

    // Sweet spot
    ctx.fillStyle = '#65a30d';
    ctx.fillRect(barX + barW * 0.40, barY, barW * 0.20, 24);

    // Moving needle
    const norm = (Math.sin(phase) + 1) / 2;
    const nx = barX + norm * barW;
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(nx - 4, barY - 6, 8, 36);
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    draw(dt);
    requestAnimationFrame(loop);
  }

  tensionSlider.addEventListener('input', () => { tensionVal.textContent = tensionSlider.value; });
  tieBtn.addEventListener('click', tripKnotter);
  resetBtn.addEventListener('click', () => { bales = 0; streak = 0; score = 0; speed = 1.6; updateHud(); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); tripKnotter(); }
    if (e.key === 'Escape') helpModal.classList.add('hidden');
  });

  updateHud();
  requestAnimationFrame(loop);
})();
