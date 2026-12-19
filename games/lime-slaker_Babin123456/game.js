(() => {
  const canvas = document.getElementById('slakeCanvas');
  const ctx = canvas.getContext('2d');
  const batchEl = document.getElementById('batchDisplay');
  const tempEl = document.getElementById('tempDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const waterSlider = document.getElementById('waterSlider');
  const waterVal = document.getElementById('waterVal');
  const hoeBtn = document.getElementById('hoeBtn');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  const W = canvas.width;
  const H = canvas.height;
  let batch = 1;
  let temp = 92;
  let score = 0;
  let lastTime = performance.now();

  function updateHud() {
    batchEl.textContent = `${batch} / 10`;
    tempEl.textContent = `${Math.round(temp)} C`;
    tempEl.style.color = temp >= 85 && temp <= 105 ? '#4ade80' : '#f87171';
    scoreEl.textContent = `${score}`;
  }

  function stirBatch() {
    if (temp >= 85 && temp <= 105) {
      score += 110 + batch * 15;
      batch = batch >= 10 ? 1 : batch + 1;
    } else {
      score = Math.max(0, score - 25);
    }
    updateHud();
  }

  function draw(dt) {
    const water = parseInt(waterSlider.value, 10);
    const heat = 6.5 + batch * 0.6;
    const cool = water * 0.14;
    temp = Math.min(140, Math.max(50, temp + (heat - cool) * dt * 4));

    ctx.clearRect(0, 0, W, H);

    // Slaking trough
    ctx.fillStyle = '#292524';
    ctx.fillRect(140, 180, 620, 180);
    ctx.fillStyle = temp > 105 ? '#fdba74' : '#f5f5f4';
    ctx.fillRect(160, 220, 580, 120);

    updateHud();
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    draw(dt);
    requestAnimationFrame(loop);
  }

  waterSlider.addEventListener('input', () => { waterVal.textContent = waterSlider.value; });
  hoeBtn.addEventListener('click', stirBatch);
  resetBtn.addEventListener('click', () => { batch = 1; temp = 92; score = 0; updateHud(); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); stirBatch(); }
    if (e.key === 'Escape') helpModal.classList.add('hidden');
  });

  updateHud();
  requestAnimationFrame(loop);
})();
