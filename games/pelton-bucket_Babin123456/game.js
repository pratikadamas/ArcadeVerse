(() => {
  const canvas = document.getElementById('peltonCanvas');
  const ctx = canvas.getContext('2d');
  const headEl = document.getElementById('headDisplay');
  const effEl = document.getElementById('effDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const needleSlider = document.getElementById('needleSlider');
  const needleVal = document.getElementById('needleVal');
  const genBtn = document.getElementById('genBtn');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  const W = canvas.width;
  const H = canvas.height;
  let head = 1;
  let score = 0;
  let angle = 0;
  let lastTime = performance.now();

  function getEfficiency() {
    const target = 40 + (head % 5) * 10;
    const val = parseInt(needleSlider.value, 10);
    return Math.max(20, Math.round(100 - Math.abs(val - target) * 1.5));
  }

  function updateHud() {
    const eff = getEfficiency();
    headEl.textContent = `${head} / 10`;
    effEl.textContent = `${eff}%`;
    effEl.style.color = eff >= 85 ? '#4ade80' : '#f87171';
    scoreEl.textContent = `${score}`;
  }

  function lockGrid() {
    const eff = getEfficiency();
    if (eff >= 85) {
      score += eff + head * 15;
      head = head >= 10 ? 1 : head + 1;
    } else {
      score = Math.max(0, score - 25);
    }
    updateHud();
  }

  function draw(dt) {
    angle += dt * (2 + parseInt(needleSlider.value, 10) * 0.05);
    ctx.clearRect(0, 0, W, H);

    // Water jet
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(100, 315, 320, 14);

    // Pelton wheel
    const cx = 480;
    const cy = 220;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.arc(0, 0, 90, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.fillStyle = '#eab308';
      ctx.fillRect(Math.cos(a) * 95 - 8, Math.sin(a) * 95 - 8, 16, 16);
    }
    ctx.restore();
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    draw(dt);
    requestAnimationFrame(loop);
  }

  needleSlider.addEventListener('input', () => { needleVal.textContent = needleSlider.value; updateHud(); });
  genBtn.addEventListener('click', lockGrid);
  resetBtn.addEventListener('click', () => { head = 1; score = 0; updateHud(); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); lockGrid(); }
    if (e.key === 'Escape') helpModal.classList.add('hidden');
  });

  updateHud();
  requestAnimationFrame(loop);
})();
