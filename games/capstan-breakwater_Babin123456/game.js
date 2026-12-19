(() => {
  const canvas = document.getElementById('harborCanvas');
  const ctx = canvas.getContext('2d');
  const surgeEl = document.getElementById('surgeDisplay');
  const loadEl = document.getElementById('loadDisplay');
  const scoreEl = document.getElementById('scoreDisplay');
  const tensionSlider = document.getElementById('tensionSlider');
  const tensionVal = document.getElementById('tensionVal');
  const braceBtn = document.getElementById('braceBtn');
  const resetBtn = document.getElementById('resetBtn');
  const helpBtn = document.getElementById('helpBtn');
  const closeHelpBtn = document.getElementById('closeHelpBtn');
  const helpModal = document.getElementById('helpModal');

  const W = canvas.width;
  const H = canvas.height;
  let surge = 1;
  let score = 0;
  let wavePhase = 0;
  let lastTime = performance.now();

  function getChainLoad() {
    const wind = parseInt(tensionSlider.value, 10);
    const boreForce = 35 + surge * 5;
    return Math.round((wind + boreForce) / 2);
  }

  function updateHud() {
    const load = getChainLoad();
    surgeEl.textContent = `${surge} / 10`;
    loadEl.textContent = `${load}%`;
    loadEl.style.color = load >= 45 && load <= 80 ? '#4ade80' : '#f87171';
    scoreEl.textContent = `${score}`;
  }

  function braceSurge() {
    const load = getChainLoad();
    if (load >= 45 && load <= 80) {
      score += 110 + surge * 15;
      surge = surge >= 10 ? 1 : surge + 1;
    } else {
      score = Math.max(0, score - 25);
    }
    updateHud();
  }

  function draw(dt) {
    wavePhase += dt * (2 + surge * 0.25);
    ctx.clearRect(0, 0, W, H);

    // Harbor water
    ctx.fillStyle = '#0369a1';
    ctx.fillRect(0, 220 + Math.sin(wavePhase) * 14, W, H);

    // Stone piers
    ctx.fillStyle = '#475569';
    ctx.fillRect(0, 140, 110, 320);
    ctx.fillRect(W - 110, 140, 110, 320);

    // Catenary harbor chain
    const sag = 110 - parseInt(tensionSlider.value, 10);
    const load = getChainLoad();
    ctx.strokeStyle = load >= 45 && load <= 80 ? '#4ade80' : '#f59e0b';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(110, 180);
    ctx.quadraticCurveTo(W / 2, 180 + sag, W - 110, 180);
    ctx.stroke();
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    draw(dt);
    requestAnimationFrame(loop);
  }

  tensionSlider.addEventListener('input', () => { tensionVal.textContent = tensionSlider.value; updateHud(); });
  braceBtn.addEventListener('click', braceSurge);
  resetBtn.addEventListener('click', () => { surge = 1; score = 0; updateHud(); });
  helpBtn.addEventListener('click', () => helpModal.classList.remove('hidden'));
  closeHelpBtn.addEventListener('click', () => helpModal.classList.add('hidden'));
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') { e.preventDefault(); braceSurge(); }
    if (e.key === 'Escape') helpModal.classList.add('hidden');
  });

  updateHud();
  requestAnimationFrame(loop);
})();
