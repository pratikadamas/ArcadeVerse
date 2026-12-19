(() => {
  const canvas = document.getElementById('floorCanvas');
  const ctx = canvas.getContext('2d');
  const gritEl = document.getElementById('gritDisplay');
  const polishEl = document.getElementById('polishDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const slurrySlider = document.getElementById('slurrySlider');
  const slurryVal = document.getElementById('slurryVal');
  const passBtn = document.getElementById('passBtn');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  const W = canvas.width;
  const H = canvas.height;
  const GRITS = [50, 100, 200, 400, 800, 1500, 3000];
  let gritIdx = 0;
  let polish = 0;
  let score = 0;
  let headX = 180;
  let dir = 1;
  let lastTime = performance.now();

  function updateHud() {
    gritEl.textContent = `${GRITS[gritIdx]} Grit`;
    polishEl.textContent = `${polish}%`;
    scoreEl.textContent = `${score}`;
  }

  function polishPass() {
    const slurry = parseInt(slurrySlider.value, 10);
    if (slurry >= 45 && slurry <= 80) {
      polish += 25;
      score += 80 + gritIdx * 20;
      if (polish >= 100) {
        polish = 0;
        gritIdx = gritIdx >= GRITS.length - 1 ? 0 : gritIdx + 1;
      }
    } else {
      score = Math.max(0, score - 20);
    }
    updateHud();
  }

  function draw(dt) {
    headX += dir * (140 + gritIdx * 20) * dt;
    if (headX > W - 140 || headX < 140) dir *= -1;
    ctx.clearRect(0, 0, W, H);

    // Terrazzo slab
    ctx.fillStyle = '#334155';
    ctx.fillRect(80, 120, W - 160, 220);

    // Planetary grinder head
    ctx.beginPath();
    ctx.arc(headX, H / 2, 52, 0, Math.PI * 2);
    ctx.fillStyle = '#38bdf8';
    ctx.fill();
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    draw(dt);
    requestAnimationFrame(loop);
  }

  slurrySlider.addEventListener('input', () => { slurryVal.textContent = slurrySlider.value; });
  passBtn.addEventListener('click', polishPass);
  resetBtn.addEventListener('click', () => { gritIdx = 0; polish = 0; score = 0; updateHud(); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); polishPass(); }
    if (e.key === 'Escape') helpModal.classList.add('hidden');
  });

  updateHud();
  requestAnimationFrame(loop);
})();
