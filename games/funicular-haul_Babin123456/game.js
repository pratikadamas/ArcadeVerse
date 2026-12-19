(() => {
  const canvas = document.getElementById('funicCanvas');
  const ctx = canvas.getContext('2d');
  const runEl = document.getElementById('runDisplay');
  const speedEl = document.getElementById('speedDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const ballastSlider = document.getElementById('ballastSlider');
  const ballastVal = document.getElementById('ballastVal');
  const dockBtn = document.getElementById('dockBtn');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  const W = canvas.width;
  const H = canvas.height;
  let run = 1;
  let score = 0;
  let pos = 0.2;
  let lastTime = performance.now();

  function getSpeed() {
    const ballast = parseInt(ballastSlider.value, 10);
    const lowerLoad = 35 + (run % 5) * 8;
    return Math.max(0.5, +((ballast - lowerLoad) * 0.08 + 2.4).toFixed(1));
  }

  function updateHud() {
    const spd = getSpeed();
    runEl.textContent = `${run} / 10`;
    speedEl.textContent = `${spd.toFixed(1)} m/s`;
    speedEl.style.color = spd >= 2.0 && spd <= 3.2 ? '#4ade80' : '#f87171';
    scoreEl.textContent = `${score}`;
  }

  function dockStation() {
    const spd = getSpeed();
    if (spd >= 2.0 && spd <= 3.2) {
      score += 120 + run * 15;
      run = run >= 10 ? 1 : run + 1;
    } else {
      score = Math.max(0, score - 25);
    }
    updateHud();
  }

  function draw(dt) {
    pos = (pos + dt * 0.15 * getSpeed()) % 1;
    ctx.clearRect(0, 0, W, H);

    // Steep incline track
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(100, 380);
    ctx.lineTo(800, 90);
    ctx.stroke();

    // Twin counterbalanced cars
    const c1x = 100 + pos * 700;
    const c1y = 380 - pos * 290;
    const c2x = 800 - pos * 700;
    const c2y = 90 + pos * 290;

    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(c1x - 18, c1y - 16, 36, 20);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(c2x - 18, c2y - 16, 36, 20);
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    draw(dt);
    requestAnimationFrame(loop);
  }

  ballastSlider.addEventListener('input', () => { ballastVal.textContent = ballastSlider.value; updateHud(); });
  dockBtn.addEventListener('click', dockStation);
  resetBtn.addEventListener('click', () => { run = 1; score = 0; updateHud(); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); dockStation(); }
    if (e.key === 'Escape') helpModal.classList.add('hidden');
  });

  updateHud();
  requestAnimationFrame(loop);
})();
