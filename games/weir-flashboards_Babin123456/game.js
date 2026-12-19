(() => {
  const canvas = document.getElementById('weirCanvas');
  const ctx = canvas.getContext('2d');
  const stormEl = document.getElementById('stormDisplay');
  const headEl = document.getElementById('headDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const boardsSlider = document.getElementById('boardsSlider');
  const boardsVal = document.getElementById('boardsVal');
  const holdBtn = document.getElementById('holdBtn');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  const W = canvas.width;
  const H = canvas.height;
  let storm = 1;
  let head = 62;
  let score = 0;
  let lastTime = performance.now();

  function updateHud() {
    stormEl.textContent = `${storm} / 10`;
    headEl.textContent = `${Math.round(head)}%`;
    headEl.style.color = head >= 45 && head <= 85 ? '#4ade80' : '#f87171';
    scoreEl.textContent = `${score}`;
  }

  function holdCrest() {
    if (head >= 45 && head <= 85) {
      score += 110 + storm * 15;
      storm = storm >= 10 ? 1 : storm + 1;
    } else {
      score = Math.max(0, score - 25);
    }
    updateHud();
  }

  function draw(dt) {
    const boards = parseInt(boardsSlider.value, 10);
    const inflow = 3.2 + storm * 0.45;
    const outflow = (6 - boards) * 0.95;
    head = Math.min(100, Math.max(10, head + (inflow - outflow) * dt * 4));

    ctx.clearRect(0, 0, W, H);

    // Reservoir water
    const waterY = H - (head / 100) * 320 - 40;
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(40, waterY, 480, H - waterY);

    // Concrete spillway
    ctx.fillStyle = '#475569';
    ctx.fillRect(520, 260, 40, H - 260);

    // Wooden flashboards
    for (let i = 0; i < boards; i++) {
      ctx.fillStyle = '#b45309';
      ctx.fillRect(526, 240 - i * 22, 28, 18);
    }

    // Downstream tailrace
    ctx.fillStyle = '#0369a1';
    ctx.fillRect(560, 380, 300, H - 380);

    updateHud();
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    draw(dt);
    requestAnimationFrame(loop);
  }

  boardsSlider.addEventListener('input', () => { boardsVal.textContent = boardsSlider.value; });
  holdBtn.addEventListener('click', holdCrest);
  resetBtn.addEventListener('click', () => { storm = 1; head = 62; score = 0; updateHud(); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); holdCrest(); }
    if (e.key === 'Escape') helpModal.classList.add('hidden');
  });

  updateHud();
  requestAnimationFrame(loop);
})();
